import type { Platform } from "@openmers/core"

type Bucket = { count: number; resetAt: number }

function liveBucket(bucket: Bucket | undefined, now: number): Bucket | undefined {
  return bucket && bucket.resetAt > now ? bucket : undefined
}

/**
 * Fixed-window counter state kept in the platform cache. The window reset time is stored on the
 * bucket, so a hit never extends the window.
 */
export async function windowLimitAllows(
  platform: Pick<Platform, "cache">,
  keys: readonly string[],
  limit: number,
  now: number,
): Promise<boolean> {
  for (const key of keys) {
    const bucket = liveBucket(await platform.cache.get<Bucket>(key), now)
    if (bucket && bucket.count >= limit) return false
  }
  return true
}

/** Adds one event to each key's fixed window, starting the window at `now`. */
export async function recordWindowEvent(
  platform: Pick<Platform, "cache">,
  keys: readonly string[],
  windowMs: number,
  now: number,
): Promise<void> {
  for (const key of keys) {
    const bucket = liveBucket(await platform.cache.get<Bucket>(key), now)
    const next: Bucket = bucket
      ? { count: bucket.count + 1, resetAt: bucket.resetAt }
      : { count: 1, resetAt: now + windowMs }
    const ttlSeconds = Math.max(1, Math.ceil((next.resetAt - now) / 1000))
    await platform.cache.set(key, next, { ttlSeconds })
  }
}
