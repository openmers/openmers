import type { Platform } from "@openmers/core"
import { describe, expect, it } from "vitest"
import {
  GIFT_CARD_REDEEM_LIMIT,
  GIFT_CARD_REDEEM_WINDOW_MS,
  giftCardRedeemAllowed,
  recordGiftCardRedeemFailure,
} from "./giftCardLimit"

// The map ignores ttlSeconds; expiry comes from the resetAt stored on each bucket.
function platform(): Pick<Platform, "cache"> {
  const store = new Map<string, unknown>()
  return {
    cache: {
      get: async (key: string) => store.get(key),
      set: async (key: string, value: unknown) => {
        store.set(key, value)
      },
    },
  } as unknown as Pick<Platform, "cache">
}

const NOW = 1_700_000_000_000
const KEYS = ["customer:1", "ip:1.2.3.4"]

describe("gift card redeem limit", () => {
  it("allows five failures, then blocks", async () => {
    const p = platform()
    for (let i = 0; i < GIFT_CARD_REDEEM_LIMIT; i++) {
      expect(await giftCardRedeemAllowed(p, KEYS, NOW + i)).toBe(true)
      await recordGiftCardRedeemFailure(p, KEYS, NOW + i)
    }
    expect(GIFT_CARD_REDEEM_LIMIT).toBe(5)
    expect(await giftCardRedeemAllowed(p, KEYS, NOW + 10)).toBe(false)
  })

  it("blocks when any one key is exhausted", async () => {
    const p = platform()
    for (let i = 0; i < GIFT_CARD_REDEEM_LIMIT; i++) {
      await recordGiftCardRedeemFailure(p, ["ip:1.2.3.4"], NOW)
    }
    expect(await giftCardRedeemAllowed(p, ["customer:2"], NOW)).toBe(true)
    expect(await giftCardRedeemAllowed(p, ["customer:2", "ip:1.2.3.4"], NOW)).toBe(false)
  })

  it("resets after the fixed window and later failures do not extend it", async () => {
    const p = platform()
    await recordGiftCardRedeemFailure(p, KEYS, NOW)
    const late = NOW + GIFT_CARD_REDEEM_WINDOW_MS - 1
    for (let i = 1; i < GIFT_CARD_REDEEM_LIMIT; i++)
      await recordGiftCardRedeemFailure(p, KEYS, late)
    expect(await giftCardRedeemAllowed(p, KEYS, late)).toBe(false)
    expect(await giftCardRedeemAllowed(p, KEYS, NOW + GIFT_CARD_REDEEM_WINDOW_MS)).toBe(true)

    await recordGiftCardRedeemFailure(p, KEYS, NOW + GIFT_CARD_REDEEM_WINDOW_MS)
    expect(await giftCardRedeemAllowed(p, KEYS, NOW + GIFT_CARD_REDEEM_WINDOW_MS)).toBe(true)
  })
})
