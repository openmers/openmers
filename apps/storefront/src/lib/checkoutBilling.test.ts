import { RpcError } from "@openmers/contract/client"
import { describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { runCheckoutAction } from "./checkout"

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

function context() {
  return {
    checkoutPath: "/checkout",
    cartPath: "/cart",
    companyPath: "/account/company",
    headers: {},
  }
}

function fakeClient() {
  const cart = { setAddress: vi.fn().mockResolvedValue({ cart: null }) }
  return { client: { cart } as unknown as ShopClient, cart }
}

describe("runCheckoutAction billing address", () => {
  it("sends a separate billing address with company and tax number", async () => {
    const { client, cart } = fakeClient()
    const result = await runCheckoutAction(
      form({
        action: "address",
        email: "a@example.com",
        addressLine1: "Main 1",
        city: "Berlin",
        country: "DE",
        billing_addressLine1: "Office 2",
        billing_city: "Hamburg",
        billing_country: "de",
        billing_company: "ACME",
        billing_taxId: "DE123456789",
        billing_taxIdType: "vat",
      }),
      client,
      context(),
    )
    expect(result).toEqual({ kind: "redirect", location: "/checkout#payment" })
    expect(cart.setAddress).toHaveBeenCalledWith({
      email: "a@example.com",
      shipping: { addressLine1: "Main 1", city: "Berlin", country: "DE" },
      billing: {
        addressLine1: "Office 2",
        city: "Hamburg",
        country: "DE",
        company: "ACME",
        taxId: "DE123456789",
        taxIdType: "vat",
      },
    })
  })

  it("omits billing when the section is empty", async () => {
    const { client, cart } = fakeClient()
    await runCheckoutAction(
      form({
        action: "address",
        email: "a@example.com",
        addressLine1: "Main 1",
        city: "Berlin",
        country: "DE",
        billing_addressLine1: "",
        billing_city: "",
        billing_country: "",
      }),
      client,
      context(),
    )
    expect(cart.setAddress).toHaveBeenCalledWith({
      email: "a@example.com",
      shipping: { addressLine1: "Main 1", city: "Berlin", country: "DE" },
    })
  })

  it("rejects a partially filled billing address", async () => {
    const { client, cart } = fakeClient()
    const result = await runCheckoutAction(
      form({
        action: "address",
        email: "a@example.com",
        addressLine1: "Main 1",
        city: "Berlin",
        country: "DE",
        billing_company: "ACME",
      }),
      client,
      context(),
    )
    expect(result).toMatchObject({ kind: "error", code: "billing_invalid" })
    expect(cart.setAddress).not.toHaveBeenCalled()
  })

  const base = {
    action: "address",
    email: "a@example.com",
    addressLine1: "Main 1",
    city: "Berlin",
    country: "DE",
    phone: "+4915112345678",
    billing_addressLine1: "Office 2",
    billing_city: "Hamburg",
    billing_country: "DE",
  }

  it.each([
    ["a missing required billing phone", {}, "required checkout field missing: phone"],
    ["a malformed billing postal code", { billing_postalCode: "!" }, "invalid postalCode"],
  ])("reports %s from the API as billing_invalid", async (_label, extra, message) => {
    const { client, cart } = fakeClient()
    cart.setAddress.mockRejectedValue(new RpcError("INVALID_INPUT", { message }))
    const result = await runCheckoutAction(form({ ...base, ...extra }), client, context())
    expect(result).toEqual({
      kind: "error",
      code: "billing_invalid",
      location: "/checkout?error=billing_invalid",
    })
  })

  it("keeps address_invalid when the shipping section is at fault", async () => {
    const { client, cart } = fakeClient()
    cart.setAddress.mockRejectedValue(
      new RpcError("INVALID_INPUT", { message: "required checkout field missing: phone" }),
    )
    const { phone: _phone, ...noShippingPhone } = base
    const result = await runCheckoutAction(
      form({ ...noShippingPhone, billing_phone: "+4915112345678" }),
      client,
      context(),
    )
    expect(result).toMatchObject({ code: "address_invalid" })
  })
})
