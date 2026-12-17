import { describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import {
  handleQuickOrderPage,
  type QuickOrderPageContext,
  quickOrderPath,
  resultMessage,
  runQuickOrder,
} from "./quickOrderPage"

const channel = vi.hoisted(() => ({
  info: { code: "main", type: "b2c", defaultLang: "en", langs: ["en"] },
}))

vi.mock("./api", () => ({
  createShopApi: () => ({}),
  getChannelInfo: async () => channel.info,
}))

function context(): QuickOrderPageContext {
  return {
    request: new Request("https://shop.test/quick-order"),
    url: new URL("https://shop.test/quick-order"),
    params: {},
    response: { status: 200, headers: new Headers() },
  }
}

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

  it.each([
    ["b2c", 404, "missing"],
    ["b2b", 200, "quickOrder"],
    ["hybrid", 200, "quickOrder"],
  ] as const)("gates the page by channel type: %s", async (type, status, view) => {
    channel.info = { code: "main", type, defaultLang: "en", langs: ["en"] }
    const Astro = context()
    const result = await handleQuickOrderPage(Astro)
    expect(Astro.response.status).toBe(status)
    expect("view" in result ? result.view : "response").toBe(view)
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
