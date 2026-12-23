import { issueGuestToken } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness, NOW, signedIn } from "../checkout/testHarness"
import { deliveredOrder } from "../returns/testOrder"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function customerId(h: Harness, email: string) {
  return h.one<number>("SELECT id FROM customers WHERE email_normalized = ?", email.toLowerCase())
}

describe("shop reorder", () => {
  it("refuses another customer's order", async () => {
    const h = await commerceHarness(closers)
    const a = await signedIn(h, "a@example.com")
    const b = await signedIn(h, "b@example.com")
    const { orderId } = deliveredOrder(h, await customerId(h, "a@example.com"), 1)

    expect((await a.call("shop/reorder/apply", { orderId })).status).toBe(200)
    const foreign = await b.call("shop/reorder/apply", { orderId })
    expect(foreign.status).toBe(404)
    expect((await b.call("shop/cart/get", {})).json.cart).toBeNull()
  })

  it("adds the order's lines at the current price", async () => {
    const h = await commerceHarness(closers)
    const a = await signedIn(h, "a@example.com")
    const { orderId } = deliveredOrder(h, await customerId(h, "a@example.com"), 2)
    // The old order stored 1200 gross; the cart must price from today's price list.
    h.run("UPDATE prices SET amount = 2500")

    const result = await a.call("shop/reorder/apply", { orderId })
    expect(result.status).toBe(200)
    expect(result.json).toEqual({ added: 1, skipped: [] })
    const cart = (await a.call("shop/cart/get", {})).json.cart
    expect(cart.lines[0]).toMatchObject({ name: "Pen", quantity: 2, unitPrice: 2500 })
  })

  it("skips a line whose stock ran out and names it", async () => {
    const h = await commerceHarness(closers)
    const a = await signedIn(h, "a@example.com")
    const { orderId } = deliveredOrder(h, await customerId(h, "a@example.com"), 2)
    h.run("UPDATE stock_levels SET on_hand = 0")

    const result = await a.call("shop/reorder/apply", { orderId })
    expect(result.status).toBe(200)
    expect(result.json).toEqual({ added: 0, skipped: ["Item"] })
    expect((await a.call("shop/cart/get", {})).json.cart.lines).toEqual([])
  })

  it("counts units already in the cart against available stock", async () => {
    const h = await commerceHarness(closers)
    const a = await signedIn(h, "a@example.com")
    const { orderId } = deliveredOrder(h, await customerId(h, "a@example.com"), 2)
    await a.call("shop/cart/addLine", { variant: h.variant, quantity: 2 })
    h.run("UPDATE stock_levels SET on_hand = 3, reserved = 0, safety = 0")

    const result = await a.call("shop/reorder/apply", { orderId })
    expect(result.status).toBe(200)
    expect(result.json).toEqual({ added: 0, skipped: ["Item"] })
    const cart = (await a.call("shop/cart/get", {})).json.cart
    expect(cart.lines).toMatchObject([{ quantity: 2 }])
  })

  it("counts stock across lines of the same variant", async () => {
    const h = await commerceHarness(closers)
    const a = await signedIn(h, "a@example.com")
    const { orderId, lineId } = deliveredOrder(h, await customerId(h, "a@example.com"), 3)
    h.run(
      `INSERT INTO order_lines (public_id, order_id, variant_id, name, sku, unit_price_net,
         unit_price_gross, base_unit_price, quantity, stock_units, location_id)
       SELECT 'itm_dup', order_id, variant_id, 'Item 2', sku, unit_price_net, unit_price_gross,
         base_unit_price, quantity, stock_units, location_id FROM order_lines WHERE public_id = ?`,
      lineId,
    )
    h.run("UPDATE stock_levels SET on_hand = 5, reserved = 0, safety = 0")

    const result = await a.call("shop/reorder/apply", { orderId })
    expect(result.status).toBe(200)
    expect(result.json).toEqual({ added: 1, skipped: ["Item 2"] })
  })

  it("takes a set from its components, a pack from its base and lets a backorder through", async () => {
    const h = await commerceHarness(closers)
    const a = await signedIn(h, "a@example.com")
    const { orderId } = deliveredOrder(h, await customerId(h, "a@example.com"), 2)
    const set = h.one<number>("SELECT id FROM product_variants WHERE public_id = ?", h.variant)
    const part = h.run(
      `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
       SELECT 'var_part', product_id, 'PART', tax_category_id, 0, 0 FROM product_variants WHERE id = ?`,
      set,
    )
    h.run("UPDATE stock_levels SET variant_id = ?, on_hand = 5, reserved = 0, safety = 0", part)
    const apply = async () => {
      h.run("DELETE FROM cart_lines")
      return (await a.call("shop/reorder/apply", { orderId })).json.added
    }
    h.run(
      `INSERT INTO variant_components (variant_id, component_id, quantity, position, created_at)
       VALUES (?, ?, 2, 0, 0)`,
      set,
      part,
    )
    expect(await apply()).toBe(1)
    h.run("UPDATE variant_components SET quantity = 3")
    expect(await apply()).toBe(0)

    h.run("DELETE FROM variant_components")
    h.run(
      "UPDATE product_variants SET base_variant_id = ?, unit_factor = 2 WHERE id = ?",
      part,
      set,
    )
    expect(await apply()).toBe(1)
    h.run("UPDATE product_variants SET unit_factor = 3 WHERE id = ?", set)
    expect(await apply()).toBe(0)
    h.run("UPDATE product_variants SET allow_backorder = 1 WHERE id = ?", set)
    expect(await apply()).toBe(1)
  })

  it("lets a guest token re-add its own order, never another one", async () => {
    const h = await commerceHarness(closers)
    await signedIn(h, "a@example.com")
    const { orderId } = deliveredOrder(h, await customerId(h, "a@example.com"), 2)
    const token = await issueGuestToken({ platform: h.platform, now: NOW }, orderId)
    const guest = h.client()

    const result = await guest.call("shop/reorder/apply", { token })
    expect(result.status).toBe(200)
    expect(result.json).toEqual({ added: 1, skipped: [] })
    const cart = (await guest.call("shop/cart/get", {})).json.cart
    expect(cart.lines[0]).toMatchObject({ name: "Pen", quantity: 2 })

    expect((await guest.call("shop/reorder/apply", { token: "otk_unknown" })).status).toBe(404)
    // An order id alone never stands in for a session.
    expect((await h.client().call("shop/reorder/apply", { orderId })).status).toBe(401)
  })

  it("skips a line that needs an image personalization and counts it", async () => {
    const h = await commerceHarness(closers)
    await signedIn(h, "a@example.com")
    const { orderId, lineId } = deliveredOrder(h, await customerId(h, "a@example.com"), 1)
    h.run(
      "UPDATE order_lines SET personalization = ? WHERE public_id = ?",
      '{"art":"med_x"}',
      lineId,
    )
    const token = await issueGuestToken({ platform: h.platform, now: NOW }, orderId)

    const result = await h.client().call("shop/reorder/apply", { token })
    expect(result.status).toBe(200)
    expect(result.json).toEqual({ added: 0, skipped: ["Item"] })
  })

  it("ignores a corrupt personalization column instead of failing", async () => {
    const h = await commerceHarness(closers)
    await signedIn(h, "a@example.com")
    const { orderId, lineId } = deliveredOrder(h, await customerId(h, "a@example.com"), 1)
    h.run("UPDATE order_lines SET personalization = ? WHERE public_id = ?", "{broken", lineId)
    const token = await issueGuestToken({ platform: h.platform, now: NOW }, orderId)

    const result = await h.client().call("shop/reorder/apply", { token })
    expect(result.status).toBe(200)
    expect(result.json).toEqual({ added: 1, skipped: [] })
  })
})
