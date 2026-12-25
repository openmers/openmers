import type { Entitlements, Platform, Storage } from "@openmers/core"
import { logError, readOutside, selfHostEntitlements } from "@openmers/core"
import { createDohResolver } from "../worker/doh"
import { d1Atomic, d1Batch } from "./cloudflare/atomic"
import type {
  D1Binding,
  KvBinding,
  QueueBinding,
  R2Bucket,
  RateLimitBinding,
  WaitUntil,
} from "./cloudflare/bindings"
import { type WorkerLoaderBinding, workerCodeRunner } from "./cloudflare/codeRunner"
import { objectCopies } from "./cloudflare/copies"
import { createD1 } from "./cloudflare/d1"
import type { EdgeCacheStorage } from "./cloudflare/edgeCache"
import { createKvCache } from "./cloudflare/kv-cache"
import { withLongLists } from "./cloudflare/longLists"
import { purgeTags } from "./cloudflare/purge"
import { createPurgeLater, type HeldPurges } from "./cloudflare/purgeLater"
import { createEnqueue, watchOutbox } from "./cloudflare/queue"
import { createRateLimit } from "./cloudflare/rate-limit"
import type { ObjectStorage } from "./cloudflare/sqlStorage"

/** The subset of the Worker environment this adapter reads; unbound optional services degrade. */
export type CloudflareEnv = {
  /** D1 primary database; required. */
  DB?: D1Binding
  /** KV namespace behind `cache`; without it the cache is request-scoped memory only. */
  KV?: KvBinding
  /** R2 bucket behind `storage`; without it every storage call fails loudly. */
  MEDIA?: R2Bucket
  /** Queues producer behind `enqueue`; without it `waitUntil` nudges the consumer. */
  JOBS?: QueueBinding
  /** Rate Limiting bindings behind `rateLimit`; the other two fall back to the first, and without it
   * every request passes. */
  RATE_LIMITER?: RateLimitBinding
  RATE_LIMITER_STRICT?: RateLimitBinding
  RATE_LIMITER_TIGHT?: RateLimitBinding
  /** Worker Loader (Workers Paid) behind `codeRunner`; without it the shop's own small apps are off. */
  LOADER?: WorkerLoaderBinding
  /** VPC service of a model on a private network; without it the model is asked over the internet. */
  LLM?: { fetch: typeof fetch }
  /** Cache purge REST API credentials; without both, tag purge is a no-op. */
  CF_ZONE_ID?: string
  CF_API_TOKEN?: string
}

export type CloudflarePlatformOptions = {
  /** Bookmark carried in from the previous request (D1 Sessions API). */
  bookmark?: string
  /** `ctx.waitUntil`; needed for the queue-less enqueue fallback. */
  waitUntil?: WaitUntil
  /** Consumer tick for the `waitUntil` fallback (one outbox batch). */
  run?: () => Promise<void>
  /** R2 (`r2Storage(env.MEDIA)`) or another driver; without one every storage call fails loudly. */
  storage?: Storage
  /** Of the Durable Object that serves this request; copies of the shop for trials live there. */
  object?: ObjectStorage
  /** Local Cache API handle for URL-shaped purge tags. */
  edge?: EdgeCacheStorage
  /** Without a KEK the vault is dormant (item 11). */
  kek?: string
  cacheTtlSeconds?: number
  rateLimitWindowSeconds?: number
  /** Shared logger for adapters that swallow errors; defaults to `logError`. */
  log?: (message: string, error: unknown) => void
  /** Injected for tests (purge REST call); defaults to the global `fetch`. */
  fetch?: typeof fetch
  /** Self-host default for now; the paid control plane replaces it in the private repo. */
  entitlements?: Entitlements
}

export type CloudflarePlatform = Platform &
  HeldPurges & {
    /** Bookmark observed by the read session; pass it to the next request's `bookmark` option. */
    collectBookmark(): string | undefined
    /** A job row was written through this platform: call `enqueue` to have it run now. */
    queuedJobs(): boolean
  }

/** Every storage call fails loudly instead of silently dropping an upload. */
function missingStorage(): Storage {
  const fail = (): never => {
    throw new Error(
      "no storage driver configured for Cloudflare: pass `storage` (r2Storage(env.MEDIA) or an S3 driver)",
    )
  }
  const failAsync = async (): Promise<never> => fail()
  return {
    put: failAsync,
    get: failAsync,
    delete: failAsync,
    head: failAsync,
    url: fail,
    signedUrl: failAsync,
  }
}

/**
 * Assembles the Cloudflare `Platform` (`01-platform-arayuzu` §10) from Worker bindings: D1 primary +
 * read session, `batch()`-based `atomic`, KV cache, Cache purge API, Queues or `waitUntil`, rate limit.
 * `env` is read here and nowhere else; the returned object is request-scoped.
 */
export function createCloudflarePlatform(
  env: CloudflareEnv,
  opts: CloudflarePlatformOptions = {},
): CloudflarePlatform {
  if (!env.DB) throw new Error("Cloudflare platform requires the D1 binding `DB`")
  const log = opts.log ?? logError
  const database = withLongLists(env.DB)
  const { db, queuedJobs } = watchOutbox(database)
  const d1 = createD1(db, { bookmark: opts.bookmark })

  return {
    db: d1.db,
    readDb: d1.readDb,
    atomic: d1Atomic(db),
    batch: d1Batch(db),
    storage: opts.storage ?? missingStorage(),
    cache: createKvCache(env.KV, { ttlSeconds: opts.cacheTtlSeconds, log }),
    ...createPurgeLater({
      send: (tags) =>
        purgeTags(tags, {
          zoneId: env.CF_ZONE_ID,
          apiToken: env.CF_API_TOKEN,
          edge: opts.edge,
          fetch: opts.fetch,
          log,
        }),
      db: d1.db,
      atomic: d1Atomic(database),
      queue: env.JOBS,
      log,
    }),
    enqueue: createEnqueue({
      queue: env.JOBS,
      waitUntil: opts.waitUntil,
      run: opts.run,
      log,
    }),
    rateLimit: createRateLimit(
      {
        general: env.RATE_LIMITER,
        strict: env.RATE_LIMITER_STRICT,
        tight: env.RATE_LIMITER_TIGHT,
      },
      { windowSeconds: opts.rateLimitWindowSeconds, log },
    ),
    entitlements: opts.entitlements ?? selfHostEntitlements,
    secrets: { kek: opts.kek },
    outside: {
      resolve: createDohResolver(),
      fetch: async (url, init) => readOutside(await fetch(url, init)),
    },
    codeRunner: env.LOADER && workerCodeRunner(env.LOADER),
    copies: opts.object && objectCopies(env.DB, opts.object),
    collectBookmark: d1.collectBookmark,
    queuedJobs,
  }
}
