import { describe, expect, it, vi } from "vitest"
import { ACCOUNT_ERROR, ACCOUNT_STATUS, runRedeemGiftCard } from "./account"
import type { ShopClient } from "./api"

const EN = { lang: "en", defaultLang: "en" }

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

function fakeClient() {
  const redeem = vi.fn().mockResolvedValue({ balance: 1500, currency: "USD" })
  const client = { account: { giftCards: { redeem } } } as unknown as ShopClient
  return { client, redeem }
}

describe("runRedeemGiftCard", () => {
  it("redeems and returns to the overview with the redeemed status", async () => {
    const { client, redeem } = fakeClient()
    const location = await runRedeemGiftCard(form({ code: " ABCD-EFGH-JKMN-PQRS " }), client, EN)
    expect(location).toBe(`/account?status=${ACCOUNT_STATUS.giftCardRedeemed}`)
    expect(redeem).toHaveBeenCalledWith({ code: "ABCD-EFGH-JKMN-PQRS" })
  })

  it("reports one generic failure and skips empty codes", async () => {
    const { client, redeem } = fakeClient()
    expect(await runRedeemGiftCard(form({ code: "" }), client, EN)).toBe(
      `/account?error=${ACCOUNT_ERROR.giftCardFailed}`,
    )
    expect(redeem).not.toHaveBeenCalled()
    redeem.mockRejectedValue(new Error("invalid"))
    expect(await runRedeemGiftCard(form({ code: "BAD" }), client, EN)).toBe(
      `/account?error=${ACCOUNT_ERROR.giftCardFailed}`,
    )
  })
})
