import { describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { runCheckoutAction } from "./checkout"

const context = { checkoutPath: "/checkout", cartPath: "/cart", companyPath: "/c", headers: {} }
const cart = {
  version: 3,
  email: "a@example.com",
  shippingAddress: { firstName: "A", addressLine1: "Main 1", city: "Berlin", country: "DE" },
  billingAddress: null,
}
const other = { billing_addressLine1: "Office 2", billing_city: "Hamburg", billing_country: "DE" }

async function place(entries: Record<string, string>, saved: object | null = cart) {
  const form = new FormData()
  const all = { action: "place", paymentMethod: "cod", version: "3", total: "100", ...entries }
  for (const [key, value] of Object.entries(all)) form.set(key, value)
  const setAddress = vi.fn().mockResolvedValue({ cart })
  const reserve = vi.fn().mockResolvedValue({ next: { kind: "placed" }, order: { id: "o" } })
  const api = {
    cart: { get: vi.fn().mockResolvedValue({ cart: saved }), setAddress },
    checkout: { reserve },
  } as unknown as ShopClient
  return { result: await runCheckoutAction(form, api, context), setAddress, reserve }
}

describe("billing address asked with the payment", () => {
  it("leaves the cart alone when it is the same", async () => {
    const { setAddress, reserve } = await place({ ...other, billingSame: "1" })
    expect(setAddress).not.toHaveBeenCalled()
    expect(reserve).toHaveBeenCalledWith({ paymentMethod: "cod", version: 3, total: 100 })
  })

  it("saves another one before the order, with the delivery address as it was", async () => {
    const { setAddress, reserve } = await place(other)
    expect(setAddress).toHaveBeenCalledWith({
      shipping: cart.shippingAddress,
      billing: { addressLine1: "Office 2", city: "Hamburg", country: "DE" },
      email: "a@example.com",
    })
    // the cart moved on by our own hand; the total still guards what the buyer saw
    expect(reserve).toHaveBeenCalledWith({ paymentMethod: "cod", total: 100 })
  })

  it("takes a saved one away again", async () => {
    const { setAddress } = await place({ ...other, billingSame: "1", billingSaved: "1" })
    expect(setAddress).toHaveBeenCalledWith({
      shipping: cart.shippingAddress,
      email: "a@example.com",
    })
  })

  it.each([
    ["the cart is gone", null],
    ["the cart was written", { ...cart, version: 4 }],
  ])("asks for the same order when it is sent twice and %s", async (_name, saved) => {
    const { setAddress, reserve } = await place(other, saved)
    expect(setAddress).not.toHaveBeenCalled()
    expect(reserve).toHaveBeenCalledWith({ paymentMethod: "cod", total: 100 })
  })

  it("does not place an order with half an address", async () => {
    const { result, reserve } = await place({ ...other, billing_addressLine1: "" })
    expect(result).toMatchObject({ kind: "error", code: "billing_invalid" })
    expect(reserve).not.toHaveBeenCalled()
  })
})

it("applies a discount code and stays at the checkout", async () => {
  const applyCoupon = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("no"))
  const api = { cart: { applyCoupon } } as unknown as ShopClient
  const form = new FormData()
  form.set("action", "coupon-apply")
  form.set("code", "TEN")
  const to = (location: string) => ({ kind: "redirect", location })
  expect(await runCheckoutAction(form, api, context)).toEqual(to("/checkout"))
  expect(await runCheckoutAction(form, api, context)).toEqual(to("/checkout?error=coupon_failed"))
})
