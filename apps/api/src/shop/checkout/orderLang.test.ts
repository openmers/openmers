import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, signedIn } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("order language", () => {
  it("places the order in the shopper's language, not the channel default", async () => {
    const h = await commerceHarness(closers)
    h.run("UPDATE channels SET default_lang = 'tr', langs = ?", JSON.stringify(["tr", "en"]))
    const place = async (email: string, headers: Record<string, string>) => {
      const c = await signedIn(h, email)
      await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 }, headers)
      const r = await c.call(
        "shop/checkout/reserve",
        { paymentMethod: "cod" },
        { "idempotency-key": `order-lang-${email}`, ...headers },
      )
      expect(r.json.next).toEqual({ kind: "placed" })
      const back = await c.call("shop/checkout/return", { reservation: r.json.reservation })
      expect(back.json.lang).toBe(headers["x-openmers-lang"] ?? "tr")
      return h.one<string>("SELECT lang FROM orders WHERE public_id = ?", r.json.order.id)
    }
    expect(await place("en@example.com", { "x-openmers-lang": "en" })).toBe("en")
    expect(await place("tr@example.com", {})).toBe("tr")
  })
})
