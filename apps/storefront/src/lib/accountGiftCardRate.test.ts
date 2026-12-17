import { RpcError } from "@openmers/contract/client"
import { describe, expect, it, vi } from "vitest"
import { ACCOUNT_ERROR, runRedeemGiftCard } from "./account"
import { accountErrorMessage } from "./accountView"
import type { ShopClient } from "./api"

const EN = { lang: "en", defaultLang: "en" }

function form(code: string): FormData {
  const data = new FormData()
  data.set("code", code)
  return data
}

describe("gift card throttle message", () => {
  it("returns the rate limited error and renders a clear message", async () => {
    const redeem = vi.fn().mockRejectedValue(new RpcError("RATE_LIMITED"))
    const client = { account: { giftCards: { redeem } } } as unknown as ShopClient
    const location = await runRedeemGiftCard(form("ABCD-EFGH-JKMN-PQRS"), client, EN)
    expect(location).toBe(`/account?error=${ACCOUNT_ERROR.rateLimited}`)
    expect(accountErrorMessage(ACCOUNT_ERROR.rateLimited)).toBe(
      "Too many attempts, try again later.",
    )
  })
})
