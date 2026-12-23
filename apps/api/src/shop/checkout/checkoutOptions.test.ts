import { getCheckoutOptions, updateCheckoutOptions, updateShippingOptions } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

type Patch = Parameters<typeof updateCheckoutOptions>[2]

async function guest(patch: Patch) {
  const h = await commerceHarness(closers)
  const channel = h.one<number>("SELECT id FROM channels LIMIT 1")
  await updateCheckoutOptions(h.platform, channel, patch, 1, { type: "system" })
  const c = h.client()
  const add = (quantity: number) => c.call("shop/cart/addLine", { variant: h.variant, quantity })
  const buy = async () => {
    await add(1)
    await c.call("shop/cart/setAddress", {
      shipping: { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" },
      email: "tip@example.com",
    })
  }
  const place = (total: number) =>
    c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", total },
      { "idempotency-key": "tip-order-1" },
    )
  return { h, c, channel, add, buy, place }
}

describe("tips", () => {
  it("follow the cart as a share and end up on the order, outside tax and items", async () => {
    const t = await guest({ tipping: true })
    await t.buy()
    const before = (await t.c.call("shop/cart/get", {})).json.cart.totals
    const items = before.gross - before.shipping
    const { cart } = (await t.c.call("shop/cart/setTip", { tip: { percent: 10 } })).json
    const tip = Math.round(items / 10)
    expect(cart.tipPercent).toBe(10)
    expect(cart.totals).toEqual({ ...before, tip, gross: before.gross + tip })
    expect((await t.place(cart.totals.gross)).status).toBe(200)
    expect(t.h.one<number>("SELECT tip FROM orders")).toBe(tip)
    expect(t.h.one<number>("SELECT total_gross FROM orders")).toBe(before.gross + tip)
    expect(t.h.one<number>("SELECT tax_total FROM orders")).toBe(before.tax)
  })

  it("can be an amount, taken back, and are refused where the shop takes none", async () => {
    const t = await guest({ tipping: true })
    await t.buy()
    const tipped = await t.c.call("shop/cart/setTip", { tip: { amount: 250 } })
    expect(tipped.json.cart.totals.tip).toBe(250)
    const none = await t.c.call("shop/cart/setTip", { tip: null })
    expect(none.json.cart.totals.tip).toBe(0)
    await updateCheckoutOptions(t.h.platform, t.channel, { tipping: false }, 2, { type: "system" })
    expect((await t.c.call("shop/cart/setTip", { tip: { percent: 10 } })).status).toBe(400)
  })
})

describe("order numbers", () => {
  it("carry the shop's prefix and suffix, without the year when it is off", async () => {
    const t = await guest({ orderPrefix: "WEB-", orderSuffix: "-TR", orderYearly: false })
    await t.buy()
    const { gross } = (await t.c.call("shop/cart/get", {})).json.cart.totals
    expect((await t.place(gross)).json.order.number).toBe("WEB-000001-TR")
  })

  it("refuse words that could make two orders share a number", async () => {
    const t = await guest({})
    const set = (patch: Patch) =>
      updateCheckoutOptions(t.h.platform, t.channel, patch, 2, { type: "system" })
    for (const patch of [{ orderPrefix: "2026-" }, { orderPrefix: "A1" }, { orderSuffix: "-2" }]) {
      await expect(set(patch)).rejects.toThrow()
    }
    const { orderPrefix } = await getCheckoutOptions(t.h.platform.db, t.channel)
    expect(orderPrefix).toBe("")
  })
})

describe("quantity limit", () => {
  it("counts what the cart already holds and still lets a line shrink", async () => {
    const t = await guest({ maxQuantity: 2 })
    expect((await t.add(2)).status).toBe(200)
    const more = await t.add(1)
    expect(more.status).toBe(400)
    expect(more.json.data).toMatchObject({ field: { key: "quantity" } })
    await updateCheckoutOptions(t.h.platform, t.channel, { maxQuantity: 1 }, 2, { type: "system" })
    const update = (quantity: number) =>
      t.c.call("shop/cart/updateLine", { variant: t.h.variant, lineKey: "", quantity })
    expect((await update(3)).status).toBe(400)
    expect((await update(1)).status).toBe(200)
  })
})

describe("shipping options", () => {
  it("offers local delivery inside its postal codes only, with its note", async () => {
    const t = await guest({})
    t.h.run("UPDATE product_variants SET fulfillment_type = 'physical'")
    t.h.run(
      `INSERT INTO shipping_methods (id, public_id, name, description, checker_code, checker_args,
          calculator_code, calculator_args, tax_category_id, created_at, updated_at)
        SELECT 900, 'shm_local', 'Courier', 'Within two hours', 'limits',
          '{"postalCodes":["627*"]}', 'flat', '{"amount":300}', min(id), 1, 1 FROM tax_categories`,
    )
    t.h.run(
      `INSERT INTO shipping_method_channels (shipping_method_id, channel_id, created_at)
        VALUES (900, ?, 1)`,
      t.channel,
    )
    await t.add(1)
    const optionsAt = async (postalCode: string) => {
      const shipping = { addressLine1: "1 Main St", city: "Springfield", country: "US", postalCode }
      const answer = await t.c.call("shop/cart/setAddress", { shipping, email: "a@example.com" })
      return answer.json.cart.shippingOptions
    }
    expect(await optionsAt("10001")).toEqual([])
    expect(await optionsAt("62701")).toMatchObject([{ description: "Within two hours" }])
  })

  it("takes stock from the buyer's country first when the shop wants it", async () => {
    const t = await guest({})
    t.h.run("UPDATE stock_locations SET country_code = 'DE'")
    t.h.run(
      `INSERT INTO stock_locations (id, public_id, name, country_code, created_at, updated_at)
        VALUES (900, 'loc_near', 'Near', 'US', 1, 1)`,
    )
    t.h.run(
      `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
        VALUES (?, 900, 9, 1, 1)`,
      t.channel,
    )
    t.h.run(
      `INSERT INTO stock_levels (variant_id, location_id, on_hand, created_at, updated_at)
        SELECT id, 900, 5, 1, 1 FROM product_variants WHERE public_id = ?`,
      t.h.variant,
    )
    const { platform } = t.h
    const actor = { type: "system" as const }
    await updateShippingOptions(platform, t.channel, { sameCountryFirst: true }, 2, actor)
    await t.buy()
    const { gross } = (await t.c.call("shop/cart/get", {})).json.cart.totals
    expect((await t.place(gross)).status).toBe(200)
    expect(t.h.one<number>("SELECT location_id FROM stock_levels WHERE reserved > 0")).toBe(900)
  })
})
