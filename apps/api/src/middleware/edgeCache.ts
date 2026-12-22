import { CHANNEL_HEADER, type ChannelSnapshot, CURRENCY_HEADER, LANG_HEADER } from "@openmers/core"
import type { Context, Next } from "hono"
import { shopHostOf } from "../http/appHelpers"
import type { AppEnv } from "../http/env"
import { type EdgeCache, isSharedCacheable } from "../platform/cloudflare/edgeCache"
import { anonymousSegment, responseCacheHeaders } from "./cacheHeaders"

export type EdgeCacheOptions = {
  /** Segment-aware adapter over the runtime Cache API (`createEdgeCache(caches.default)`). */
  cache: EdgeCache
  /** Request lifetime (`ctx.waitUntil`); a store never delays the response. */
  waitUntil: (promise: Promise<unknown>) => void
  /** Channel table of an earlier request in this isolate, for `edgeCacheFirst`. */
  recent?: RecentChannels
}

export type RecentChannels = {
  get(now: number): ChannelSnapshot | undefined
  set(snapshot: ChannelSnapshot, now: number): void
}

/** Remembers the last channel table for `ttlMs`; plain data, so requests may share it. */
export function createRecentChannels(ttlMs = 5_000): RecentChannels {
  let last: { snapshot: ChannelSnapshot; at: number } | undefined
  return {
    get: (now) => (last && now - last.at < ttlMs ? last.snapshot : undefined),
    set: (snapshot, now) => {
      last = { snapshot, at: now }
    },
  }
}

/**
 * The storefront Worker keeps its own copies (`apps/storefront/src/lib/edgeReads.ts`) and asks with this
 * header. A stored copy comes back without its `Cache-Tag`, so passing one on would make a copy there
 * that no purge can reach.
 */
const FRONT_CACHE_HEADER = "x-openmers-front-cache"

/** The stored answer, marked as a hit. */
async function storedResponse(
  c: Context<AppEnv>,
  cache: EdgeCache,
  segment: string,
): Promise<Response | undefined> {
  if (c.req.header(FRONT_CACHE_HEADER)) return undefined
  const hit = await cache.match(c.req.url, segment)
  if (!hit) return undefined
  // Cache API responses have immutable headers; rebuild so the marker can be added.
  const headers = new Headers(hit.headers)
  headers.set("x-om-edge", "hit")
  // The edge rewrites `max-age` on a stored copy (measured: 14400 s), which would let a browser keep
  // a purged entry for hours; restore the policy's own `Cache-Control` for the client.
  const policy = responseCacheHeaders({ method: "GET", path: c.req.path, segment })
  headers.set("cache-control", policy["Cache-Control"])
  return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers })
}

/**
 * Runs before the channel table is read, so a hit needs no database round trip. The remembered table
 * only picks the entry to look up: a miss goes on to read the current one, so a response built from
 * an old table is never stored.
 */
export function edgeCacheFirst(opts: EdgeCacheOptions, now: () => number) {
  return async (c: Context<AppEnv>, next: Next) => {
    const snapshot = c.req.method === "GET" ? opts.recent?.get(now()) : undefined
    if (!snapshot) return next()
    const segment = anonymousSegment(c, {
      snapshot,
      host: shopHostOf(c),
      channelHeader: c.req.header(CHANNEL_HEADER) ?? null,
      lang: c.req.header(LANG_HEADER) ?? null,
      currency: c.req.header(CURRENCY_HEADER) ?? null,
    })
    const hit = segment && (await storedResponse(c, opts.cache, segment))
    return hit || next()
  }
}

/**
 * Edge HTTP cache (`05-onbellek` §"Segment anahtarı", roadmap item 9): only an anonymous GET with a
 * resolved segment may read or write a shared entry. The key is the full request URL (so `Host` is part
 * of it) plus the segment. Runs before `cacheHeaders` so the header middleware has already classified a
 * miss's response by the time this middleware decides whether it may be stored.
 */
export function edgeCache(opts: EdgeCacheOptions) {
  return async (c: Context<AppEnv>, next: Next): Promise<void> => {
    if (c.req.method.toUpperCase() !== "GET") return next()
    const segment = anonymousSegment(c)
    if (!segment) return next()

    const { snapshot, now } = c.get("apiContext")
    opts.recent?.set(snapshot, now)
    const hit = await storedResponse(c, opts.cache, segment)
    if (hit) {
      c.res = hit
      return
    }

    await next()
    // `isSharedCacheable` also rejects Set-Cookie, `private`, `no-store` and non-200 responses.
    if (!isSharedCacheable(c.res)) return
    opts.waitUntil(opts.cache.put(c.req.url, segment, c.res.clone()))
    c.res.headers.set("x-om-edge", "miss")
  }
}
