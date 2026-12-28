import { describe, expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { runCheckoutAction } from "./checkout"
import { toCheckoutModel } from "./checkoutView"

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

const context = {
  checkoutPath: "/checkout",
  cartPath: "/cart",
  companyPath: "/account/company",
  headers: {},
}

function reserveClient(reserve: ReturnType<typeof vi.fn>) {
  return { checkout: { reserve } } as unknown as ShopClient
}

describe("checkout store credit", () => {
  it("forwards opt-in only when the checkbox is ticked", async () => {
    const reserve = vi.fn().mockResolvedValue({ next: { kind: "placed" }, order: null })
    await runCheckoutAction(
      form({
        action: "place",
        paymentMethod: "cod",
        idempotencyKey: "key-12345678",
        useStoreCredit: "1",
      }),
      reserveClient(reserve),
      context,
    )
    expect(reserve).toHaveBeenCalledWith({ paymentMethod: "cod", useStoreCredit: true })

    reserve.mockClear()
    await runCheckoutAction(
      form({ action: "place", paymentMethod: "cod", idempotencyKey: "key-12345678" }),
      reserveClient(reserve),
      context,
    )
    expect(reserve).toHaveBeenCalledWith({ paymentMethod: "cod" })
  })

  it("shows the checkbox model only for a positive balance", () => {
    const cart = {
      id: "cart_1",
      version: 1,
      currency: "USD",
      email: null,
      couponCodes: [],
      discounts: [],
      tipPercent: null,
      prepared: false,
      shippingAddress: null,
      billingAddress: null,
      shippingMethod: null,
      lines: [
        {
          variant: "var_1",
          lineKey: "k",
          name: "Pen",
          sku: "PEN",
          slug: null,
          thumb: null,
          quantity: 1,
          quantityRule: null,
          personalization: null,
          labels: {},
          images: {},
          available: true,
          unitPrice: 1000,
          amount: 1000,
          discount: 0,
          tax: 0,
          gross: 1000,
        },
      ],
      deliveryCountries: null,
      needsShipping: false,
      shippingOptions: [],
      paymentMethods: [],
      totals: {
        subtotal: 1000,
        discount: 0,
        shipping: 0,
        tax: 0,
        taxAdded: 0,
        tip: 0,
        net: 1000,
        gross: 1000,
      },
    }
    const withCredit = toCheckoutModel(cart, "en", [], { balance: 400, currency: "USD" })
    expect(withCredit?.storeCredit).toEqual({
      available: 400,
      availableText: expect.stringContaining("4"),
    })
    expect(toCheckoutModel(cart, "en", [], { balance: 0, currency: "USD" })?.storeCredit).toBeNull()
    expect(toCheckoutModel(cart, "en", [], null)?.storeCredit).toBeNull()
  })
})
