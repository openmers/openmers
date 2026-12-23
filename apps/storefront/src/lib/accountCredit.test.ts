import { describe, expect, it, vi } from "vitest"
import { loadAccountCredit, toCreditHistoryModel } from "./accountCredit"
import type { ShopClient } from "./api"
import { requestTranslator, translator } from "./i18n"

describe("toCreditHistoryModel", () => {
  it("keeps the sign and ordering of ledger rows", () => {
    const model = toCreditHistoryModel(
      [
        { amount: 1500, currency: "USD", reason: "Refund", createdAt: Date.UTC(2026, 0, 1) },
        { amount: -500, currency: "USD", reason: "Order", createdAt: Date.UTC(2026, 0, 2) },
      ],
      "en",
    )
    expect(model).toHaveLength(2)
    expect(model[0]).toMatchObject({ reason: "Refund" })
    expect(model[1]).toMatchObject({ reason: "Order" })
    expect(model[0]?.amount).not.toBe(model[1]?.amount)
  })
})

it("says the ledger's own reasons in the shop's language and keeps written ones", () => {
  const reasons = ["Gift card ••••YTDM", "Order 2026-000007", "Order cancelled", "Order refunded"]
  const rows = [...reasons, "Order was late"].map((reason) => ({
    amount: 1,
    currency: "TRY",
    reason,
    createdAt: 0,
  }))
  const shown = requestTranslator.run(translator("tr"), () => toCreditHistoryModel(rows, "tr"))
  expect(shown.map((entry) => entry.reason)).toEqual([
    "Hediye kartı ••••YTDM",
    "Sipariş 2026-000007",
    "Sipariş iptal edildi",
    "Sipariş iade edildi",
    "Order was late",
  ])
})

describe("loadAccountCredit", () => {
  it("returns the balance and mapped history when the API succeeds", async () => {
    const get = vi.fn().mockResolvedValue({ balance: 2500, currency: "USD" })
    const history = vi.fn().mockResolvedValue({
      entries: [
        { amount: 1000, currency: "USD", reason: "Refund", createdAt: Date.UTC(2026, 0, 1) },
      ],
    })
    const api = { account: { credit: { get, history } } } as unknown as ShopClient
    const result = await loadAccountCredit(api, "en")
    expect(result.credit).toEqual({ balance: 2500, currency: "USD" })
    expect(result.creditHistory).toHaveLength(1)
    expect(result.creditHistory?.[0]?.reason).toBe("Refund")
  })

  it("degrades each call to null on failure", async () => {
    const get = vi.fn().mockRejectedValue(new Error("down"))
    const history = vi.fn().mockRejectedValue(new Error("down"))
    const api = { account: { credit: { get, history } } } as unknown as ShopClient
    expect(await loadAccountCredit(api, "en")).toEqual({ credit: null, creditHistory: null })
  })
})
