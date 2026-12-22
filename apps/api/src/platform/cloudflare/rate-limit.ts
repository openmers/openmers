import { logError, type RateLimit } from "@openmers/core"
import { type RateLimitBucket, rateLimitBucket } from "../rateLimitBucket"
import type { RateLimitBinding } from "./bindings"

export type RateLimitOptions = {
  /** Seconds reported in `Retry-After` when the limiter refuses; the binding does not say. */
  windowSeconds?: number
  /** Logged, never thrown; defaults to `logError`. */
  log?: (message: string, error: unknown) => void
}

const DEFAULT_WINDOW_SECONDS = 60

/** Bindings by budget; the period is fixed in the Wrangler config (`ratelimits`). */
export type RateLimiters = {
  general?: RateLimitBinding
  strict?: RateLimitBinding
  /** Brute-force and spam targets: gift card and coupon codes, blog comments. */
  tight?: RateLimitBinding
}

const LIMITERS: Record<RateLimitBucket, keyof RateLimiters> = {
  general: "general",
  // Its own counter all the same: the key names the group.
  catalog: "general",
  // Identity buckets come on top of the per-client one: a third party must not exhaust them cheaply.
  adminLogin: "general",
  apiKey: "general",
  strict: "strict",
  giftCardRedeem: "tight",
  coupon: "tight",
  blogComment: "tight",
}

/**
 * `RateLimit` port over the Workers Rate Limiting bindings (`01-platform-arayuzu` §"rateLimit"), with the
 * same fail-open contract as the Node adapter: a missing binding or a thrown error lets the request
 * through and is logged. Limiting is a protection layer, not a correctness condition. Retry-after is a
 * fixed window guess because the binding returns only `{ success }`.
 * shortcut: the binding counts per location over at most 60 s, so the 15-minute and daily budgets of
 * the Node target become a tight per-minute one; a Durable Object counter if codes get brute-forced.
 */
export function createRateLimit(limiters: RateLimiters, opts: RateLimitOptions = {}): RateLimit {
  const log = opts.log ?? logError
  const retryAfter = opts.windowSeconds ?? DEFAULT_WINDOW_SECONDS

  return async (key) => {
    const binding = limiters[LIMITERS[rateLimitBucket(key)]] ?? limiters.general
    if (!binding) return { ok: true }
    try {
      const { success } = await binding.limit({ key })
      return success ? { ok: true } : { ok: false, retryAfter }
    } catch (error) {
      log("rate limit binding failed; passing the request", error)
      return { ok: true }
    }
  }
}
