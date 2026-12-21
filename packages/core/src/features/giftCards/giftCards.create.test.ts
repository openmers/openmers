import { describe, expect, it } from "vitest"
import { admin, NOW, setup } from "./giftCards.fixtures"
import { createGiftCard } from "./index"

describe("gift card creation", () => {
  it("rejects invalid create inputs", async () => {
    const s = await setup()
    const base = {
      amount: 100,
      currency: "USD",
      channelId: s.channelId,
      actor: admin(s),
      now: NOW,
    }
    await expect(createGiftCard(s.p, { ...base, amount: 0 })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(createGiftCard(s.p, { ...base, note: "x".repeat(201) })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(createGiftCard(s.p, { ...base, currency: "US" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(createGiftCard(s.p, { ...base, currency: "XYZ" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(createGiftCard(s.p, { ...base, amount: 100_000_001 })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(createGiftCard(s.p, { ...base, amount: 100_000_000 })).resolves.toBeDefined()
    await expect(
      createGiftCard(s.p, { ...base, actor: { type: "anonymous", permissions: new Set() } }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" })
    for (const expiresAt of [0, -1, 1.5, NOW - 1, NOW])
      await expect(createGiftCard(s.p, { ...base, expiresAt })).rejects.toMatchObject({
        code: "INVALID_INPUT",
      })
  })
})
