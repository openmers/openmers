import type { Platform } from "@openmers/core"

/** Failed redeem attempts allowed per customer and visitor address inside one window. */
export const GIFT_CARD_REDEEM_LIMIT = 5
export const GIFT_CARD_REDEEM_WINDOW_MS = 15 * 60_000

type Bucket = { count: number; resetAt: number }

function liveBucket(bucket: Bucket | undefined, now: number): Bucket | undefined {
  return bucket && bucket.resetAt > now ? bucket : undefined
}

/**
 * Failure-only throttle for gift card redemption: successful redeems never touch the buckets, so a
 * customer who enters a code correctly keeps the full allowance. State lives in the platform cache
 * with the fixed-window reset time stored on the bucket, so a failure never extends the window.
 */
export async function giftCardRedeemAllowed(
  platform: Pick<Platform, "cache">,
  keys: readonly string[],
  now: number,
): Promise<boolean> {
  for (const key of keys) {
    const bucket = liveBucket(await platform.cache.get<Bucket>(key), now)
    if (bucket && bucket.count >= GIFT_CARD_REDEEM_LIMIT) return false
  }
  return true
}

export async function recordGiftCardRedeemFailure(
  platform: Pick<Platform, "cache">,
  keys: readonly string[],
  now: number,
): Promise<void> {
  for (const key of keys) {
    const bucket = liveBucket(await platform.cache.get<Bucket>(key), now)
    const next: Bucket = bucket
      ? { count: bucket.count + 1, resetAt: bucket.resetAt }
      : { count: 1, resetAt: now + GIFT_CARD_REDEEM_WINDOW_MS }
    const ttlSeconds = Math.max(1, Math.ceil((next.resetAt - now) / 1000))
    await platform.cache.set(key, next, { ttlSeconds })
  }
}
