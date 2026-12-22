import { getCheckoutFields, updateCheckoutFields } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness, NOW } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const ACTOR = { type: "admin" as const, id: 1 }
const BASE_ADDRESS = {
  addressLine1: "Main 1",
  city: "Berlin",
  country: "DE",
}

async function channelId(h: Harness): Promise<number> {
  return h.one<number>("SELECT id FROM channels LIMIT 1")
}

async function guestWithLine(h: Harness) {
  const c = h.client()
  const added = await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  expect(added.status).toBe(200)
  return c
}

describe("shop cart address checkout fields", () => {
  it("keeps today's defaults when the setting is absent", async () => {
    const h = await commerceHarness(closers)
    const c = await guestWithLine(h)
    const res = await c.call("shop/cart/setAddress", {
      shipping: {
        ...BASE_ADDRESS,
        company: "ACME",
        addressLine2: "Floor 2",
        postalCode: "10115",
        phone: "+49301234567",
        district: "Mitte",
      },
      email: "a@example.com",
    })
    expect(res.status).toBe(200)
    expect(res.json.cart.shippingAddress).toMatchObject({
      ...BASE_ADDRESS,
      company: "ACME",
      addressLine2: "Floor 2",
      postalCode: "10115",
      phone: "+49301234567",
      district: "Mitte",
    })
  })

  it("rejects an address missing a required field and accepts it when present", async () => {
    const h = await commerceHarness(closers)
    const c = await guestWithLine(h)
    await updateCheckoutFields(h.platform, await channelId(h), { phone: "required" }, NOW, ACTOR)

    const missing = await c.call("shop/cart/setAddress", {
      shipping: BASE_ADDRESS,
      email: "a@example.com",
    })
    expect(missing.status).toBe(400)
    expect(missing.json.code).toBe("INVALID_INPUT")
    expect(missing.json.message).toContain("phone")

    const ok = await c.call("shop/cart/setAddress", {
      shipping: { ...BASE_ADDRESS, phone: "+49301234567" },
      email: "a@example.com",
    })
    expect(ok.status).toBe(200)
    expect(ok.json.cart.shippingAddress.phone).toBe("+49301234567")
  })

  it("strips hidden values before validation on shipping and billing", async () => {
    const h = await commerceHarness(closers)
    const c = await guestWithLine(h)
    await updateCheckoutFields(
      h.platform,
      await channelId(h),
      { company: "hidden", phone: "hidden" },
      NOW,
      ACTOR,
    )

    const res = await c.call("shop/cart/setAddress", {
      shipping: { ...BASE_ADDRESS, company: "ACME", phone: "not-a-phone" },
      billing: {
        addressLine1: "Office 2",
        city: "Hamburg",
        country: "DE",
        company: "Other",
        phone: "bad",
      },
      email: "a@example.com",
    })
    expect(res.status).toBe(200)
    expect(res.json.cart.shippingAddress).not.toHaveProperty("company")
    expect(res.json.cart.shippingAddress).not.toHaveProperty("phone")
    expect(res.json.cart.billingAddress).not.toHaveProperty("company")
    expect(res.json.cart.billingAddress).not.toHaveProperty("phone")
  })

  it("asks for one valid tax number and uses it on both addresses", async () => {
    const h = await commerceHarness(closers)
    const c = await guestWithLine(h)
    await updateCheckoutFields(h.platform, await channelId(h), { taxId: "required" }, NOW, ACTOR)
    const shipping = { addressLine1: "Cadde 1", city: "İstanbul", country: "TR" }
    const set = (body: object) =>
      c.call("shop/cart/setAddress", { email: "a@example.com", ...body })

    const missing = await set({ shipping })
    expect(missing.json.message).toContain("taxId")
    const wrong = await set({ shipping: { ...shipping, taxId: "12345678901" } })
    expect(wrong.json.message).toContain("invalid tax id")

    const billing = { ...shipping, company: "Acme", taxId: "1234567890" }
    const ok = await set({ shipping, billing })
    expect(ok.status).toBe(200)
    expect(ok.json.cart.shippingAddress.taxId).toBe("1234567890")
    expect(ok.json.cart.billingAddress.taxId).toBe("1234567890")
  })

  it("reads a setting saved before the tax number was a field", async () => {
    const h = await commerceHarness(closers)
    const id = await channelId(h)
    await updateCheckoutFields(h.platform, id, { phone: "required" }, NOW, ACTOR)
    h.run("UPDATE settings SET value = json_remove(value, '$.taxId') WHERE key = 'checkout.fields'")
    expect(await getCheckoutFields(h.platform.db, id)).toMatchObject({
      phone: "required",
      taxId: "optional",
    })
  })
})
