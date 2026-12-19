import { updateCheckoutFields } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, NOW } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const address = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }

async function setup() {
  const h = await commerceHarness(closers)
  const a = await admin(h)
  const created = await a.call("admin/customers/create", { email: "fields@example.com" })
  expect(created.status).toBe(200)
  const channelId = h.one<number>("SELECT id FROM channels LIMIT 1")
  const body = (extra: Record<string, unknown> = {}) => ({
    idempotencyKey: "manual-order-fields-0001",
    customer: created.json.id as string,
    lines: [{ variant: h.variant, quantity: 1 }],
    shippingAddress: address,
    paymentMethod: "cod",
    ...extra,
  })
  return { h, a, channelId, body }
}

describe("admin manual order checkout fields", () => {
  it("refuses a shipping address missing a required channel field", async () => {
    const { h, a, channelId, body } = await setup()
    await updateCheckoutFields(h.platform, channelId, { phone: "required" }, NOW, {
      type: "admin",
      id: 1,
    })
    const res = await a.call("admin/orders/create", body())
    expect(res.status).toBe(400)
    expect(res.json).toMatchObject({ code: "INVALID_INPUT" })
    expect(res.json.message).toContain("phone")
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("refuses a billing address missing a required channel field", async () => {
    const { h, a, channelId, body } = await setup()
    await updateCheckoutFields(h.platform, channelId, { phone: "required" }, NOW, {
      type: "admin",
      id: 1,
    })
    const res = await a.call("admin/orders/create", body({ billingAddress: address }))
    expect(res.status).toBe(400)
    expect(res.json).toMatchObject({ code: "INVALID_INPUT" })
    expect(res.json.message).toContain("phone")
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("strips hidden channel fields from shipping and billing", async () => {
    const { h, a, channelId, body } = await setup()
    await updateCheckoutFields(h.platform, channelId, { company: "hidden" }, NOW, {
      type: "admin",
      id: 1,
    })
    const res = await a.call(
      "admin/orders/create",
      body({
        billingAddress: { ...address, company: "Other" },
        shippingAddress: { ...address, company: "ACME" },
      }),
    )
    expect(res.status).toBe(200)
    const stored = JSON.parse(
      h.one<string>("SELECT shipping_address FROM orders WHERE public_id = ?", res.json.order.id),
    )
    expect(stored).not.toHaveProperty("company")
    const billing = JSON.parse(
      h.one<string>("SELECT billing_address FROM orders WHERE public_id = ?", res.json.order.id),
    )
    expect(billing).not.toHaveProperty("company")
  })
})
