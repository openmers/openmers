import type { Platform } from "@openmers/core"
import { recordWindowEvent, windowLimitAllows } from "../rateWindow"

/** Failed redeem attempts allowed per customer and visitor address inside one window. */
export const GIFT_CARD_REDEEM_LIMIT = 5
export const GIFT_CARD_REDEEM_WINDOW_MS = 15 * 60_000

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
  return windowLimitAllows(platform, keys, GIFT_CARD_REDEEM_LIMIT, now)
}

export async function recordGiftCardRedeemFailure(
  platform: Pick<Platform, "cache">,
  keys: readonly string[],
  now: number,
): Promise<void> {
  await recordWindowEvent(platform, keys, GIFT_CARD_REDEEM_WINDOW_MS, now)
}
