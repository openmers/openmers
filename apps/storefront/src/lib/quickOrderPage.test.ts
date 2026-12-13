import { describe, expect, it } from "vitest"
import type { ShopClient } from "./api"
import { quickOrderPath, resultMessage, runQuickOrder } from "./quickOrderPage"

const client = (addMany: (input: { csv: string }) => Promise<unknown>) =>
  ({ cart: { addMany } }) as unknown as ShopClient

describe("quick order page", () => {
  it("keeps the default language prefix-less", () => {
    expect(quickOrderPath("en", "en")).toBe("/quick-order")
    expect(quickOrderPath("tr", "en")).toBe("/tr/quick-order")
  })

  it("words every status for the shopper", () => {
    expect(resultMessage("not_found")).toBe("SKU not found")
    expect(resultMessage("rejected", "INVALID_INPUT")).toContain("9999")
    expect(resultMessage("rejected", "PERSONALIZATION_INVALID")).toContain("personalization")
    expect(resultMessage("rejected")).toBe("Could not be added")
  })

  it("maps results and cuts an oversized paste to the contract cap", async () => {
    let sent = ""
    const out = await runQuickOrder(
      client(async ({ csv }) => {
        sent = csv
        return {
          cart: null,
          results: [{ sku: "A", quantity: 1, status: "added" }],
          errors: [{ line: 2, message: "bad" }],
        }
      }),
      "x".repeat(100_005),
    )
    expect(sent).toHaveLength(100_000)
    expect(out).toEqual({
      results: [{ sku: "A", quantity: 1, status: "added", message: "Added to cart" }],
      errors: [{ line: 2, message: "bad" }],
      failed: false,
    })
  })

  it("turns an API failure into one notice", async () => {
    const out = await runQuickOrder(
      client(async () => {
        throw new Error("down")
      }),
      "A,1",
    )
    expect(out.failed).toBe(true)
  })
})
