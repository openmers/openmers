import { updateCheckoutFields } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness, NOW, signedIn } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const address = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }
let n = 0

async function cartWithAddress(h: Harness, extra: Record<string, unknown> = {}) {
  const c = await signedIn(h, "reserve-fields@example.com")
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const set = await c.call("shop/cart/setAddress", {
    shipping: address,
    billing: address,
    email: "reserve-fields@example.com",
  })
  expect(set.status).toBe(200)
  const channelId = h.one<number>("SELECT id FROM channels LIMIT 1")
  if (Object.keys(extra).length > 0) {
    await updateCheckoutFields(h.platform, channelId, extra, NOW, { type: "admin", id: 1 })
  }
  return { c, channelId }
}

describe("checkout reserve checkout fields", () => {
  it("names a new guest after the address and leaves a known customer as is", async () => {
    const h = await commerceHarness(closers)
    const order = async (firstName: string) => {
      const c = h.client()
      await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
      await c.call("shop/cart/setAddress", {
        shipping: { ...address, firstName, lastName: "Lovelace" },
        email: "guest-name@example.com",
      })
      const r = await c.call(
        "shop/checkout/reserve",
        { paymentMethod: "cod" },
        { "idempotency-key": `guest-name-${++n}` },
      )
      expect(r.status).toBe(200)
    }
    const name = () => h.one<string>("SELECT first_name || ' ' || last_name FROM customers")
    await order("Ada")
    expect(name()).toBe("Ada Lovelace")
    await order("Grace")
    expect(name()).toBe("Ada Lovelace")
  })

  it("refuses shipping when a required field is missing", async () => {
    const h = await commerceHarness(closers)
    const { c } = await cartWithAddress(h, { phone: "required" })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": `fields-ship-${++n}` },
    )
    expect(r.status).toBe(400)
    expect(r.json).toMatchObject({ code: "INVALID_INPUT" })
    expect(r.json.message).toContain("phone")
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("refuses billing when a required field is missing", async () => {
    const h = await commerceHarness(closers)
    const { c } = await cartWithAddress(h)
    const channelId = h.one<number>("SELECT id FROM channels LIMIT 1")
    await updateCheckoutFields(h.platform, channelId, { district: "required" }, NOW, {
      type: "admin",
      id: 1,
    })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": `fields-bill-${++n}` },
    )
    expect(r.status).toBe(400)
    expect(r.json).toMatchObject({ code: "INVALID_INPUT" })
    expect(r.json.message).toContain("district")
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("strips hidden fields from the reserved addresses", async () => {
    const h = await commerceHarness(closers)
    const { c } = await cartWithAddress(h)
    const channelId = h.one<number>("SELECT id FROM channels LIMIT 1")
    await updateCheckoutFields(h.platform, channelId, { company: "hidden", phone: "hidden" }, NOW, {
      type: "admin",
      id: 1,
    })
    h.run(
      `UPDATE carts SET shipping_address = ?, billing_address = ?`,
      JSON.stringify({ ...address, company: "ACME", phone: "+15551234567" }),
      JSON.stringify({ ...address, company: "Other", phone: "+15557654321" }),
    )
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": `fields-hide-${++n}` },
    )
    expect(r.status).toBe(200)
    const shipping = JSON.parse(h.one<string>("SELECT shipping_address FROM orders"))
    expect(shipping).not.toHaveProperty("company")
    expect(shipping).not.toHaveProperty("phone")
    const billing = JSON.parse(h.one<string>("SELECT billing_address FROM orders"))
    expect(billing).not.toHaveProperty("company")
    expect(billing).not.toHaveProperty("phone")
  })
})
