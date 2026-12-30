import {
  createChannelRegistry,
  getSettingsVersion,
  loadChannels,
  logError,
  runMaintenanceOnce,
  runOutboxOnce,
} from "@openmers/core"
import { runAgentCronTick } from "./admin/agents/triggers"
import { storeAppClock } from "./admin/storeApps/jobs"
import { smsSource } from "./admin/storeApps/sms"
import { createApp } from "./app"
import { createCommerceConfig } from "./commerce/config"
import { httpExternalTaxPort } from "./commerce/httpExternalTax"
import { agentRuntimeFromEnv } from "./features/agent/runtime"
import { createRecentChannels } from "./middleware/edgeCache"
import {
  type CloudflareEnv,
  type CloudflarePlatform,
  createCloudflarePlatform,
} from "./platform/cloudflare"
import { createEdgeCache, type EdgeCacheStorage } from "./platform/cloudflare/edgeCache"
import { WAKE } from "./platform/cloudflare/queue"
import { r2Storage } from "./platform/cloudflare/r2"
import type { ObjectStorage } from "./platform/cloudflare/sqlStorage"
import { emailFromEnv, workingEmail } from "./platform/email"
import { smsFromEnv, smsWorks } from "./platform/sms"
import type { ServedStorage } from "./platform/storageLinks"
import { store } from "./store"
import { agentRoom, type KeepAlive, type RoomNamespace, roomFor } from "./worker/agentRoom"
import { readBookmark, withBookmark } from "./worker/bookmark"
import { r2S3Credentials, readWorkerEnv, type WorkerConfig, WorkerConfigError } from "./worker/env"
import { workerJobHandlers } from "./worker/jobHandlers"
import { loadRates } from "./worker/loadRates"

/**
 * Cloudflare Workers entry point (`01-platform-arayuzu` §11): the same `createApp` as the Node
 * server, built per request over D1/R2/KV/Queues. `fetch` serves HTTP, `queue` runs one outbox batch
 * as soon as a request has written a job, `scheduled` runs one outbox tick plus one maintenance tick.
 *
 * Webhook delivery needs the SSRF guard's DNS check, and Workers exposes no DNS lookup API, so
 * `webhook` jobs resolve through DNS over HTTPS (`./worker/doh`) before delivery. Workers' own
 * `fetch` cannot reach private ranges, but the guard still checks every resolved address before
 * sending. Known residual risk (roadmap 64.1): the resolved address is not pinned for the
 * subsequent fetch, leaving a DNS rebinding window.
 *
 * Export only the handler object, the Durable Object class and types: the runtime refuses to start when
 * an entry module exports any other value.
 */

/** Worker `env` is the binding set plus plain vars and secrets; only strings are configuration. */
export type WorkerEnv = CloudflareEnv & { AGENT?: RoomNamespace } & Record<string, unknown>

export type ScheduledController = { scheduledTime: number; cron?: string }
export type QueueBatch = { messages: readonly unknown[]; queue?: string }

/** The fetch handler's third argument; only `waitUntil` is used here. */
export type RequestContext = {
  waitUntil(promise: Promise<unknown>): void
  /** Of the Durable Object that serves the request. */
  storage?: Partial<ObjectStorage>
}

/** The Workers global Cache API shape this entry point reads (`caches.default`). */
type CachesLike = { default?: EdgeCacheStorage }

/** Outbox rows per invocation, and the message that starts the next one. */
const BATCH = 20

const emailConfig = (env: WorkerEnv) => emailFromEnv(store.email, env)
const smsConfig = (env: WorkerEnv) => smsFromEnv(store.sms, env)

function isConfigError(error: unknown): error is WorkerConfigError {
  return error instanceof WorkerConfigError
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function configErrorResponse(error: WorkerConfigError): Response {
  // Names only (missing binding/variable); no values, no stack.
  return Response.json({ error: "CONFIGURATION", message: error.message }, { status: 500 })
}

/** `origin` is the request's own address, for a deploy that sets no public URL. */
function storageFor(
  env: WorkerEnv,
  config: WorkerConfig,
  origin?: string,
): ServedStorage | undefined {
  const baseUrl = config.OPENMERS_PUBLIC_URL ?? origin
  return env.MEDIA
    ? r2Storage(env.MEDIA, {
        publicBaseUrl: config.OPENMERS_MEDIA_URL,
        s3: r2S3Credentials(config),
        links: baseUrl ? { baseUrl, secret: config.OPENMERS_AUTH_SECRET } : undefined,
      })
    : undefined
}

/**
 * Builds the request-scoped platform. A missing/invalid binding becomes a configuration error so the
 * fetch path can answer with a clear 500 JSON instead of an opaque runtime crash.
 */
function platformFor(
  env: WorkerEnv,
  config: WorkerConfig,
  storage: ServedStorage | undefined,
  bookmark?: string,
  edge?: EdgeCacheStorage,
  ctx?: RequestContext,
): CloudflarePlatform {
  try {
    return createCloudflarePlatform(env, {
      bookmark,
      edge,
      kek: config.OPENMERS_KEK,
      storage,
      object: ctx?.storage?.sql && (ctx.storage as ObjectStorage),
      // Without a queue the job batch runs in this invocation, after the response.
      waitUntil: ctx && ((promise) => ctx.waitUntil(promise)),
      run: () => tick("queue", env, Date.now()),
    })
  } catch (error) {
    throw new WorkerConfigError(errorMessage(error))
  }
}

/** Only chooses which cached answer to look up; requests that reach the app read the current table. */
const recentChannels = createRecentChannels()

async function handleRequest(
  request: Request,
  env: WorkerEnv,
  ctx?: RequestContext,
  keepAlive?: KeepAlive,
): Promise<Response> {
  try {
    const config = readWorkerEnv(env)
    // The same handle serves the HTTP cache and URL-shaped purge tags; absent outside Workers.
    const cache = (globalThis as unknown as { caches?: CachesLike }).caches?.default
    const storage = storageFor(env, config, new URL(request.url).origin)
    const platform = platformFor(env, config, storage, readBookmark(request), cache, ctx)
    const wake = async () => {
      if (platform.queuedJobs()) await platform.enqueue(WAKE)
    }
    const app = createApp({
      platform,
      servedStorage: storage,
      // Request-scoped: a module-level snapshot would go stale and be shared across isolates.
      channels: createChannelRegistry({
        load: () => loadChannels(platform),
        // shortcut: the channel table version is the global settings version for now (item 14).
        version: () => getSettingsVersion(platform.db),
        checkEveryMs: 30_000,
      }),
      authSecret: config.OPENMERS_AUTH_SECRET,
      publicUrl: config.OPENMERS_PUBLIC_URL,
      storefrontUrl: config.OPENMERS_STOREFRONT_URL,
      externalTax: httpExternalTaxPort(config),
      notify: { ...workingEmail(emailConfig(env)), sms: smsWorks(smsConfig(env)) },
      // Without its Durable Object the chat could start a turn but never finish or show it.
      agent: env.AGENT ? agentRuntimeFromEnv(config, env.LLM) : undefined,
      keepAlive: (turn) => keepAlive?.(turn.then(wake, wake)),
      edge: cache
        ? {
            cache: createEdgeCache(cache),
            recent: recentChannels,
            // Without a context (Node tests) the store still runs, just not under `waitUntil`.
            waitUntil: (promise) => (ctx ? ctx.waitUntil(promise) : void promise),
          }
        : undefined,
    })
    const response = await app.fetch(request)
    ctx?.waitUntil(wake())
    return withBookmark(response, platform.collectBookmark(), request)
  } catch (error) {
    if (isConfigError(error)) return configErrorResponse(error)
    logError("worker fetch failed", error)
    return Response.json({ error: "INTERNAL" }, { status: 500 })
  }
}

async function tick(kind: "scheduled" | "queue", env: WorkerEnv, now: number): Promise<void> {
  try {
    const config = readWorkerEnv(env)
    const platform = platformFor(env, config, storageFor(env, config))
    const configured = agentRuntimeFromEnv(config, env.LLM)
    // Agent runs take minutes: they start once the batch and maintenance are done.
    const agentRuns: (() => Promise<unknown>)[] = []
    const runtime = configured && {
      ...configured,
      defer: (work: () => Promise<unknown>) => agentRuns.push(work),
    }
    const commerce = createCommerceConfig({ platform, publicUrl: config.OPENMERS_PUBLIC_URL })
    // A failing agent tick must not starve the outbox batch and maintenance.
    if (kind === "scheduled") {
      try {
        await runAgentCronTick(platform, runtime, now, commerce)
      } catch (error) {
        logError("scheduled agent tick failed", error)
      }
      try {
        await storeAppClock(platform, now)
      } catch (error) {
        logError("scheduled app tick failed", error)
      }
    }
    const notify = { ...emailConfig(env), sms: smsSource(commerce, smsConfig(env)) }
    platform.holdPurges()
    const counters = await runOutboxOnce(
      platform,
      workerJobHandlers(runtime, commerce, config, notify),
      {
        now,
        limit: BATCH,
      },
    )
    await platform.releasePurges(counters.claimed === BATCH)
    // The rest, and jobs that these jobs queued, run in an invocation with limits of its own.
    const wake = counters.claimed === BATCH || platform.queuedJobs()
    if (wake) await platform.enqueue(WAKE)
    if (kind === "scheduled") {
      const { payments } = await commerce.get(now)
      await runMaintenanceOnce(platform, { now, payments, loadRates })
      console.log("scheduled tick", counters)
    }
    for (const run of agentRuns) await run()
    if (agentRuns.length > 0) await platform.enqueue(WAKE)
  } catch (error) {
    // The outbox row stays pending and the cron sweep retries; a poison message must not loop.
    logError(`${kind} tick failed`, error)
  }
}

export const AgentRoom = agentRoom<WorkerEnv>(handleRequest)

export default {
  async fetch(request: Request, env: WorkerEnv, ctx?: RequestContext): Promise<Response> {
    const room = await roomFor(request, env.AGENT)
    return room ? room.fetch(request) : handleRequest(request, env, ctx)
  },
  async scheduled(controller: ScheduledController, env: WorkerEnv): Promise<void> {
    await tick("scheduled", env, controller.scheduledTime || Date.now())
  },
  async queue(_batch: QueueBatch, env: WorkerEnv): Promise<void> {
    await tick("queue", env, Date.now())
  },
}
