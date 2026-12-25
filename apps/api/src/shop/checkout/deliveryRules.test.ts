import { afterEach, expect, it } from "vitest"
import { admin, commerceHarness } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const WEEK = [1, 2, 3, 4, 5, 6, 7]

/** Two flat methods on the channel, a physical product, and an owner who sets the rules. */
async function shop() {
  const h = await commerceHarness(closers)
  const channel = h.one<number>("SELECT id FROM channels LIMIT 1")
  h.run("UPDATE product_variants SET fulfillment_type = 'physical'")
  h.run("DELETE FROM shipping_method_channels")
  for (const [id, code, amount] of [
    [900, "shm_slow", 300],
    [901, "shm_fast", 900],
  ] as const) {
    h.run(
      `INSERT INTO shipping_methods (id, public_id, name, calculator_code, calculator_args,
          tax_category_id, created_at, updated_at)
        SELECT ?, ?, ?, 'flat', ?, min(id), 1, 1 FROM tax_categories`,
      id,
      code,
      code,
      JSON.stringify({ amount }),
    )
    h.run("INSERT INTO shipping_method_channels VALUES (?, ?, 1)", id, channel)
  }
  const a = await admin(h)
  const set = (part: unknown) => a.call("admin/shippingMethods/optionsUpdate", part)
  const c = h.client()
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const shipping = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }
  await c.call("shop/cart/setAddress", { shipping, email: "a@example.com" })
  const cart = async () => (await c.call("shop/cart/get", {})).json.cart
  return { h, c, set, cart }
}

const rule = (over: object) => ({
  id: "r1",
  name: "Rule",
  enabled: true,
  action: "hide",
  methods: ["shm_fast"],
  when: {},
  ...over,
})

it("renames a method for the buyer and on the order", async () => {
  const s = await shop()
  const renamed = rule({ action: "rename", title: "By plane", when: { countries: ["US"] } })
  const first = rule({ id: "r2", action: "first" })
  expect((await s.set({ rules: [renamed, first] })).status).toBe(200)
  const { shippingOptions } = await s.cart()
  expect(shippingOptions.map((o: { name: string }) => o.name)).toEqual(["By plane", "shm_slow"])

  await s.c.call("shop/cart/setShippingMethod", { method: "shm_fast" })
  const { totals } = await s.cart()
  const placed = await s.c.call(
    "shop/checkout/reserve",
    { paymentMethod: "cod", total: totals.gross },
    { "idempotency-key": "delivery-rule-1" },
  )
  expect(placed.status).toBe(200)
  expect(s.h.one<string>("SELECT method_name FROM order_shipping_lines")).toBe("By plane")
})

it("takes a hidden method off a cart that had chosen it", async () => {
  const s = await shop()
  await s.c.call("shop/cart/setShippingMethod", { method: "shm_fast" })
  await s.set({ rules: [rule({})] })
  expect(await s.cart()).toMatchObject({
    shippingMethod: null,
    shippingOptions: [{ id: "shm_slow" }],
  })
})

it("shows when a parcel arrives, and refuses rules and times that make no sense", async () => {
  const s = await shop()
  const estimates = { enabled: true, handlingDays: 1, cutoffHour: 24, workDays: WEEK }
  await s.set({ estimates: { ...estimates, transit: { shm_slow: { min: 2, max: 4 } } } })
  const [slow, fast] = (await s.cart()).shippingOptions
  // the clock of the test stands on 14 November 2023
  expect(slow.delivery).toEqual({ from: "2023-11-17", to: "2023-11-19" })
  expect(fast.delivery).toBeNull()

  const upsideDown = { ...estimates, transit: { shm_slow: { min: 4, max: 2 } } }
  expect((await s.set({ estimates: upsideDown })).status).toBe(400)
  expect((await s.set({ rules: [rule({ action: "rename" })] })).status).toBe(400)
})
