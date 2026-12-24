import { updateCheckoutFields } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const BUYER = { email: "a@example.com", firstName: "Ada", lastName: "Byron" }

/** Two warehouses with stock; orders leave from "Main" first, "Store" is a pickup place. */
async function setup() {
  const h = await commerceHarness(closers)
  h.run("UPDATE product_variants SET fulfillment_type = 'physical'")
  h.run(`INSERT INTO stock_locations (public_id, name, address_line1, city, postal_code, country_code,
      active, pickup_enabled, created_at, updated_at)
    VALUES ('loc_store', 'Store', '5 High St', 'Springfield', '62701', 'US', 1, 1, 0, 0)`)
  h.run(`INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
    SELECT 1, id, 9, 0, 0 FROM stock_locations WHERE public_id = 'loc_store'`)
  h.run(`INSERT INTO stock_levels (variant_id, location_id, on_hand, created_at, updated_at)
    SELECT v.id, l.id, 3, 0, 0 FROM product_variants v, stock_locations l
    WHERE l.public_id = 'loc_store'`)
  const method = (id: string, place: string | null) =>
    h.run(
      `INSERT INTO shipping_methods (public_id, name, calculator_code, calculator_args,
         tax_category_id, pickup_location_id, created_at, updated_at)
       SELECT ?, ?, 'flat', '{"amount":0}', (SELECT id FROM tax_categories LIMIT 1),
         (SELECT id FROM stock_locations WHERE public_id = ?), 0, 0`,
      id,
      id,
      place,
    )
  method("shm_pick", "loc_store")
  method("shm_post", null)
  h.run(`INSERT INTO shipping_method_channels (shipping_method_id, channel_id, created_at)
    SELECT id, 1, 0 FROM shipping_methods`)
  h.commerce.invalidate?.()
  const c = h.client()
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  return { h, c }
}

describe("collecting a cart", () => {
  it("asks for no address and takes the stock from the place", async () => {
    const { h, c } = await setup()
    const { cart } = (await c.call("shop/cart/get")).json
    expect(cart.pickup).toMatchObject([
      { method: "shm_pick", name: "Store", address: "5 High St, 62701 Springfield", chosen: false },
    ])
    const set = await c.call("shop/cart/setPickup", { ...BUYER, method: "shm_pick" })
    expect(set.status).toBe(200)
    expect(set.json.cart).toMatchObject({
      shippingMethod: "shm_pick",
      shippingAddress: { firstName: "Ada", addressLine1: "5 High St", country: "US" },
      pickup: [{ chosen: true }],
    })
    const placed = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", version: set.json.cart.version, total: set.json.cart.totals.gross },
      { "idempotency-key": "pickup-order-0001" },
    )
    expect(placed.status).toBe(200)
    expect(
      h.one(`SELECT l.public_id FROM stock_levels s JOIN stock_locations l ON l.id = s.location_id
        WHERE s.reserved = 1`),
    ).toBe("loc_store")
  })

  it("does not ask the place for what the shop asks of a buyer's street, only for the phone", async () => {
    const { h, c } = await setup()
    await updateCheckoutFields(
      h.platform,
      1,
      {
        district: "required",
        state: "required",
        phone: "required",
      },
      0,
      { type: "admin", id: 1 },
    )
    const pick = (extra: object) =>
      c.call("shop/cart/setPickup", { ...BUYER, ...extra, method: "shm_pick" })
    expect((await pick({})).status).toBe(400)
    const set = await pick({ phone: "+12125550100" })
    expect(set.status).toBe(200)
    const placed = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", version: set.json.cart.version, total: set.json.cart.totals.gross },
      { "idempotency-key": "pickup-order-0002" },
    )
    expect(placed.status).toBe(200)
  })

  it("forgets the place once the shopper gives an address", async () => {
    const { c } = await setup()
    await c.call("shop/cart/setPickup", { ...BUYER, method: "shm_pick" })
    const sent = await c.call("shop/cart/setAddress", {
      shipping: { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" },
      email: BUYER.email,
    })
    expect(sent.json.cart).toMatchObject({ shippingMethod: null, pickup: [{ chosen: false }] })
  })

  it("refuses a method that is no pickup place, and offers none without an address", async () => {
    const { h, c } = await setup()
    const wrong = await c.call("shop/cart/setPickup", { ...BUYER, method: "shm_post" })
    expect(wrong.status).toBe(400)
    h.run("UPDATE stock_locations SET address_line1 = NULL")
    expect((await c.call("shop/cart/get")).json.cart.pickup).toEqual([])
  })
})
