import {
  type Cache,
  createFixedWindow,
  createLru,
  type Enqueue,
  type Entitlements,
  type Platform,
  type Purge,
  type RateLimit,
  type Storage,
  selfHostEntitlements,
} from "@openmers/core"
import { nodeAtomic, nodeBatch } from "./node/atomic"
import type { NodeSqlite } from "./node/sqlite"

export type NodePlatformOptions = {
  /** Write + read-only connection pair (`openNodeSqlite`); whoever opens it closes it (`close`). */
  sqlite: NodeSqlite
  /** Without a KEK the vault is dormant (item 11). */
  kek?: string
  /** Clock is injected (can be faked in tests). */
  now?: () => number
  cacheMax?: number
  rateLimit?: {
    limit: number
    windowMs: number
    /** Per admin e-mail sign-in budget; defaults to five times `limit`. */
    adminLoginLimit?: number
    /** Per machine key budget; defaults to ten times `limit`. */
    apiKeyLimit?: number
  }
  /** Selected at startup (`storageFromEnv`: local disk or S3-compatible); tests pass the memory driver. */
  storage?: Storage
  /** Self-host default; a host with paid features passes its own port. */
  entitlements?: Entitlements
}

export type NodePlatform = Platform & { close(): void }

const CACHE_TTL_SECONDS = 60

/** No storage configured: an explicit error instead of silently swallowing writes. */
function missingStorage(): Storage {
  const fail = (): never => {
    throw new Error("no storage driver configured")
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
 * Assembles the Node (self-host) `Platform` (`01-platform-arayuzu` §9): sqlite + atomic + batch,
 * LRU cache, in-memory rate limiting. `purge` and `enqueue` are no-ops; the outbox table is the source of truth.
 */
export function createNodePlatform(opts: NodePlatformOptions): NodePlatform {
  const { sqlite } = opts
  const now = opts.now ?? Date.now
  const entries = createLru<{ value: unknown }>({ max: opts.cacheMax ?? 10_000 })

  const cache: Cache = {
    async get<T>(key: string): Promise<T | undefined> {
      return entries.get(key, now())?.value as T | undefined
    },
    async set<T>(key: string, value: T, o?: { ttlSeconds?: number }): Promise<void> {
      const ttlMs = (o?.ttlSeconds ?? CACHE_TTL_SECONDS) * 1000
      entries.set(key, { value }, now(), ttlMs)
    },
    async delete(key: string): Promise<void> {
      entries.delete(key)
    },
  }

  const purge: Purge = async (_tags) => undefined

  // shortcut: outbox item 9 — even if the nudge is lost, the poller processes the job (04-olaylar-isler-outbox).
  const enqueue: Enqueue = async (_job) => undefined

  // One storefront page makes several reads of the general `api` group, so it gets a larger budget;
  // login, checkout, search and upload stay strict. Keys are `channel:group:client`.
  // Identity buckets (per admin e-mail, per API key) are checked on top of the per-client one, so
  // they get a generous budget: a third party must not be able to cheaply exhaust a real admin's or
  // integration's allowance.
  const windowOf = (limit: number) =>
    createFixedWindow({ limit, windowMs: opts.rateLimit?.windowMs ?? 60_000 })
  const strict = windowOf(opts.rateLimit?.limit ?? 60)
  const general = windowOf(opts.rateLimit?.limit ?? 300)
  const adminLogin = windowOf(opts.rateLimit?.adminLoginLimit ?? (opts.rateLimit?.limit ?? 60) * 5)
  const apiKey = windowOf(opts.rateLimit?.apiKeyLimit ?? (opts.rateLimit?.limit ?? 60) * 10)
  // Brute-force and spam targets keep tight, long windows: failed gift card codes per customer and
  // per address, blog comments per address.
  const giftCardRedeem = createFixedWindow({ limit: 5, windowMs: 15 * 60_000 })
  const blogComment = createFixedWindow({ limit: 10, windowMs: 24 * 60 * 60_000 })
  // Coupon tries per cart and per address: every try counts, or a full bucket would still confirm a hit.
  const coupon = createFixedWindow({ limit: 20, windowMs: 15 * 60_000 })
  const rateLimit: RateLimit = async (key) => {
    const bucket = key.startsWith("giftCardRedeem:")
      ? giftCardRedeem
      : key.startsWith("blogComment:")
        ? blogComment
        : key.startsWith("coupon:")
          ? coupon
          : key.startsWith("adminLogin:email:") || key.startsWith("customerLogin:email:")
            ? adminLogin
            : key.startsWith("apiKey:")
              ? apiKey
              : key.includes(":api:")
                ? general
                : strict
    return bucket.hit(key, now())
  }

  return {
    db: sqlite.db,
    readDb: sqlite.readDb,
    atomic: nodeAtomic(sqlite.write),
    batch: nodeBatch(sqlite.write),
    storage: opts.storage ?? missingStorage(),
    cache,
    purge,
    enqueue,
    rateLimit,
    entitlements: opts.entitlements ?? selfHostEntitlements,
    secrets: { kek: opts.kek },
    close: sqlite.close,
  }
}
