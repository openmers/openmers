import {
  CHANNEL_HEADER,
  type ChannelRegistry,
  type ChannelSnapshot,
  CURRENCY_HEADER,
  createUnsubscribeSigner,
  deprecationHeaders,
  type EmailProvider,
  type ExternalTaxPort,
  LANG_HEADER,
  type LogFields,
  logError,
  type PaymentHandler,
  type Platform,
} from "@openmers/core"
import type { Context } from "hono"
import { Hono } from "hono"
import { createAdminAuth } from "./auth/adminAuth"
import { createCartSigner } from "./auth/cartToken"
import { createCustomerAuth } from "./auth/customerAuth"
import { createMailEventsKey } from "./auth/mailEventsKey"
import { type CommerceConfigSource, createCommerceConfig } from "./commerce/config"
import type { AgentRuntime } from "./features/agent/runtime"
import { healthRoute, readyRoute } from "./health"
import { MAIL_EVENTS_PATH, mailEventsHook } from "./hooks/email"
import { jwksRoute } from "./hooks/jwks"
import { paymentWebhook } from "./hooks/payments/[method]"
import { redirectUrl, resolveOrNull, shopHostOf } from "./http/appHelpers"
import type { AppEnv } from "./http/env"
import { apiError } from "./http/errors"
import { isHttps, type SecureOptions, secureResponse } from "./http/secure"
import { mountStorage } from "./http/storageRoute"
import { requestBodyLimit } from "./middleware/bodyLimit"
import { cacheHeaders } from "./middleware/cacheHeaders"
import { csrfOrigin } from "./middleware/csrfOrigin"
import { type EdgeCacheOptions, edgeCache, edgeCacheFirst } from "./middleware/edgeCache"
import { firstChannel } from "./middleware/firstChannel"
import { rateLimit } from "./middleware/rateLimit"
import type { ServedStorage } from "./platform/storageLinks"
import { restOpenApi } from "./rpc"
import type { ApiInitialContext } from "./rpc/base"
import { serveMounted } from "./rpc/mounted"

export type AppOptions = SecureOptions & {
  platform: Platform
  /** In-memory channel table (`createChannelRegistry`): no query per request. */
  channels: Pick<ChannelRegistry, "get"> & Partial<Pick<ChannelRegistry, "invalidate">>
  now?: () => number
  requestId?: () => string
  /** Session signing secret (Better Auth `secret`), at least 32 characters; the customer key is derived from it. */
  authSecret: string
  /** Public origin for Better Auth `baseURL` (`OPENMERS_PUBLIC_URL`); optional. */
  publicUrl?: string
  /** Address of the storefront when it is not the API's (`OPENMERS_STOREFRONT_URL`). */
  storefrontUrl?: string
  /** Rate limiter and webhook error log; defaults to `console.error`. */
  log?: (message: string, error: unknown, fields?: LogFields) => void
  /** Payment handlers by `handler_code`, added to the built-in manual ones. */
  paymentHandlers?: Readonly<Record<string, PaymentHandler>>
  /** Shared commerce configuration (the worker uses the same one); built from the platform if omitted. */
  commerce?: CommerceConfigSource
  /** External tax port for the built commerce configuration; ignored when `commerce` is passed. */
  externalTax?: ExternalTaxPort
  /** Local disk driver: its signed `/storage/*` links are served here (S3/R2 serve their own). */
  servedStorage?: ServedStorage
  /** Admin agent LLM runtime (`agentRuntimeFromEnv`); omitted = agent off. */
  agent?: AgentRuntime
  /** Workers only: keeps the process alive for an agent turn that outlives its request. */
  keepAlive?: (turn: Promise<unknown>) => void
  /** Notification e-mail provider; omitted = test sends report `skipped_no_provider`. `sms`: SMS can leave. */
  notify?: { email?: EmailProvider; from?: string; sms?: boolean }
  /** Dev/test only: allow localhost/private webhook URLs (`OPENMERS_WEBHOOK_ALLOW_PRIVATE=1`). */
  webhookAllowPrivate?: boolean
  /** Node behind Cloudflare: rate limit by `cf-connecting-ip` (`OPENMERS_BEHIND_CLOUDFLARE=1`). */
  behindCloudflare?: boolean
  /** Node only: replaces the private-address rule for forwarding headers. */
  isProxy?: (address: string) => boolean
  /** Edge HTTP cache + `ctx.waitUntil`; omitted on Node/self-host, where the reverse proxy caches. */
  edge?: EdgeCacheOptions
  /** Migration file names shipped with the build; omitted when the runtime cannot list them (Workers). */
  migrationFiles?: readonly string[]
  /** Test override for the synchronous CSV download row cap. */
  reportExportMaxRows?: number
}

/**
 * Hono shell (`02-api-ve-istek-baglami` §6, §8): security headers outermost, then CSRF `Origin`,
 * channel resolution and rate limiting; `/api/*` serves the cacheable GET reads, `/rpc/*` the RPC
 * routes (`rpc/`).
 */
export function createApp(opts: AppOptions): Hono<AppEnv> {
  const app = new Hono<AppEnv>()
  const log: (message: string, error: unknown, fields?: LogFields) => void = opts.log ?? logError
  const secure = (c: Context<AppEnv>, res: Response) => secureResponse(c, res, opts)
  const adminAuth = createAdminAuth({
    db: opts.platform.db,
    secret: opts.authSecret,
    baseURL: opts.publicUrl,
  })
  const customerAuth = createCustomerAuth({
    platform: opts.platform,
    secret: opts.authSecret,
    baseURL: opts.publicUrl,
    publicUrl: opts.publicUrl,
    storefrontUrl: opts.storefrontUrl,
    now: opts.now,
  })
  const commerce =
    opts.commerce ??
    createCommerceConfig({
      platform: opts.platform,
      handlers: opts.paymentHandlers,
      publicUrl: opts.publicUrl,
      externalTax: opts.externalTax,
    })
  const cartSigner = createCartSigner(opts.authSecret)
  const unsubscribeSigner = createUnsubscribeSigner(opts.authSecret)
  const ensureFirstChannel = firstChannel(opts.platform, opts.channels, opts.storefrontUrl)

  // 1) Outermost middleware: request id + security headers (including errors/404).
  app.use("*", async (c, next) => {
    c.set("requestId", opts.requestId?.() ?? crypto.randomUUID())
    await next()
    secure(c, c.res)
    // Lets an operator match a reported error body's `requestId` to a response and a log line.
    c.res.headers.set("x-request-id", c.get("requestId"))
    for (const [name, value] of Object.entries(deprecationHeaders(c.req.path) ?? {})) {
      c.res.headers.set(name, value)
    }
  })

  // 2) CSRF: form-typed, state-changing requests must have a matching `Origin`.
  app.use("*", csrfOrigin())

  // Stored objects are channel-independent; signed links guard private reads and uploads.
  if (opts.servedStorage) {
    mountStorage(app, opts.servedStorage, () => opts.now?.() ?? Date.now())
  }

  // Public key set for app iframes: channel-independent, so it is registered before channel resolution.
  app.get("/.well-known/jwks.json", jwksRoute({ platform: opts.platform, now: opts.now }))
  // Liveness probe: channel-independent like the key set; one `select 1`, no detail in the body.
  app.get("/healthz", healthRoute({ platform: opts.platform }))
  // Readiness probe: same channel-independent placement; DB + outbox + migrations, no detail in the body.
  app.get("/readyz", readyRoute({ platform: opts.platform, migrationFiles: opts.migrationFiles }))
  // Body size cap: after the storage route (it has its own upload limit), before any DB work.
  app.use("*", requestBodyLimit())

  if (opts.edge)
    app.use(
      "*",
      edgeCacheFirst(opts.edge, () => opts.now?.() ?? Date.now()),
    )

  // 3) Channel: `x-openmers-channel` takes precedence over Host; unknown domain/key 404.
  app.use("*", async (c, next) => {
    const now = opts.now?.() ?? Date.now()
    let snapshot: ChannelSnapshot = await opts.channels.get(now)
    const host = shopHostOf(c)
    const channelHeader = c.req.header(CHANNEL_HEADER) ?? null
    const lang = c.req.header(LANG_HEADER) ?? null
    let resolved = resolveOrNull({ snapshot, host, channelHeader })
    if (!resolved && snapshot.channels.length === 0 && c.req.path.startsWith("/rpc/admin/")) {
      snapshot = await ensureFirstChannel(host, now)
      resolved = resolveOrNull({ snapshot, host, channelHeader })
    }
    if (!resolved) return apiError(c, 404, "CHANNEL_UNKNOWN")
    if (resolved.kind === "redirect") {
      return c.redirect(redirectUrl(c.req.url, resolved.to, isHttps(c, opts.https)), 301)
    }
    const context: ApiInitialContext = {
      platform: opts.platform,
      snapshot,
      invalidateChannels: () => opts.channels.invalidate?.(),
      api: "shop",
      host,
      channelHeader,
      lang,
      currency: c.req.header(CURRENCY_HEADER) ?? null,
      publicUrl: opts.publicUrl,
      storefrontUrl: opts.storefrontUrl,
      now,
      requestId: c.get("requestId"),
      migrationFiles: opts.migrationFiles,
      adminAuth,
      customerAuth,
      reqHeaders: c.req.raw.headers,
      https: isHttps(c, opts.https),
      commerce,
      invalidateCommerce: () => commerce.invalidate?.(),
      cartSigner,
      unsubscribeSigner,
      mailEventsKey: createMailEventsKey(opts.authSecret),
      agent: opts.agent,
      keepAlive: opts.keepAlive,
      notify: opts.notify,
      webhookAllowPrivate: opts.webhookAllowPrivate,
      reportExportMaxRows: opts.reportExportMaxRows,
      cacheParams: { products: [] },
    }
    c.set("apiContext", context)
    c.set("channel", resolved.channel.code)
    await next()
  })

  // 4) Edge cache: anonymous GETs with a segment; before `cacheHeaders` so a miss is already classified.
  if (opts.edge) app.use("*", edgeCache(opts.edge))

  // 5) Cache headers: allow-listed `/api` GETs are public; everything else is private, no-store.
  app.use("*", cacheHeaders())

  // 6) Rate limit: bucket = channel + route group + client; passes if the limiter crashes.
  app.use(
    "*",
    rateLimit({
      platform: opts.platform,
      log,
      behindCloudflare: opts.behindCloudflare,
      isProxy: opts.isProxy,
    }),
  )

  app.post(
    "/hooks/payments/:method",
    paymentWebhook({
      platform: opts.platform,
      commerce,
      publicUrl: opts.publicUrl,
      storefrontUrl: opts.storefrontUrl,
      now: opts.now,
      log,
      behindCloudflare: opts.behindCloudflare,
      isProxy: opts.isProxy,
    }),
  )
  app.post(`${MAIL_EVENTS_PATH}:key`, mailEventsHook)

  app.all("/api/openapi.json", (c) => c.json(restOpenApi()))
  app.all("/api/*", serveMounted)
  app.all("/rpc/*", serveMounted)

  // Error and 404 responses also carry security headers; internal messages are not leaked.
  app.notFound((c) => secure(c, apiError(c, 404, "NOT_FOUND")))
  app.onError((error, c) => {
    log("unhandled request error", error, { requestId: c.get("requestId") })
    return secure(c, apiError(c, 500, "INTERNAL"))
  })

  return app
}
