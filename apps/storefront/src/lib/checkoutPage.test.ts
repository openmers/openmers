import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { type CheckoutPageContext, handleCheckoutPage } from "./checkoutPage"

const api = vi.hoisted(() => ({
  checkout: { return: vi.fn(), reserve: vi.fn(), fields: vi.fn(async () => ({ items: [] })) },
  cart: { get: vi.fn(), setAddress: vi.fn(), setShippingMethod: vi.fn() },
  account: { company: { get: vi.fn() }, credit: { get: vi.fn() }, consent: { get: vi.fn() } },
}))

vi.mock("./api", () => ({
  createShopApi: () => api,
  getChannelInfo: async () => ({
    code: "main",
    type: "b2c",
    defaultLang: "en",
    langs: ["en", "tr"],
  }),
}))

function context(query: string, formData = new FormData()): CheckoutPageContext {
  return {
    request: { method: "GET", headers: new Headers(), formData: async () => formData },
    url: new URL(`https://shop.test/checkout/return${query}`),
    params: {},
    response: { status: 200, headers: new Headers() },
    redirect: (location, status) => new Response(null, { status, headers: { location } }),
  }
}

beforeEach(() => {
  api.checkout.return.mockReset()
  api.checkout.return.mockResolvedValue({
    status: "pending",
    order: null,
    guestToken: null,
    lang: null,
  })
})

describe("checkout return page reservation", () => {
  it.each([
    ["empty", "", 404, false],
    ["64 chars", "r".repeat(64), 200, true],
    ["65 chars", "r".repeat(65), 404, false],
    ["5000 chars", "r".repeat(5000), 404, false],
  ])("%s", async (_name, reservation, status, called) => {
    const Astro = context(`?reservation=${reservation}`)
    const result = await handleCheckoutPage(Astro, "return")
    if (!("view" in result) || result.view !== "return") throw new Error("expected return view")
    expect(Astro.response.status).toBe(status)
    expect(api.checkout.return).toHaveBeenCalledTimes(called ? 1 : 0)
    expect(result.props.status).toBe(called ? "pending" : "not_found")
    if (called) expect(api.checkout.return).toHaveBeenCalledWith({ reservation })
  })

  it.each([
    ["the buyer's account", null, "/account/orders/ord_1?status=order_placed"],
    ["the guest's signed page", "otk_a", "/order?token=otk_a&status=order_placed"],
  ])("leads a placed order to %s", async (_name, guestToken, location) => {
    const order = { id: "ord_1", number: "1001" }
    api.checkout.return.mockResolvedValue({ status: "placed", order, guestToken })
    const result = await handleCheckoutPage(context("?reservation=res_1"), "return")
    if (!("response" in result)) throw new Error("expected a redirect")
    expect(result.response.status).toBe(303)
    expect(result.response.headers.get("location")).toBe(location)
  })

  it.each([
    ["placed", "tr", "/tr/order?token=otk_a&status=order_placed"],
    ["pending", "tr", "/tr/checkout/return?reservation=res_1"],
    ["pending", "en", null],
    ["pending", "removed", null],
  ])("keeps the buyer's language: %s in %s", async (status, lang, location) => {
    api.checkout.return.mockResolvedValue({
      status,
      lang,
      order: { id: "ord_1" },
      guestToken: "otk_a",
    })
    const result = await handleCheckoutPage(context("?reservation=res_1"), "return")
    expect("response" in result ? result.response.headers.get("location") : null).toBe(location)
  })

  it("maps an API NOT_FOUND to the 404 not_found view and rethrows other errors", async () => {
    api.checkout.return.mockRejectedValueOnce(new RpcError("NOT_FOUND"))
    const Astro = context("?reservation=res_1")
    const result = await handleCheckoutPage(Astro, "return")
    expect(Astro.response.status).toBe(404)
    expect("view" in result && result.view === "return" && result.props.status).toBe("not_found")

    api.checkout.return.mockRejectedValueOnce(new RpcError("INTERNAL"))
    await expect(handleCheckoutPage(context("?reservation=res_2"), "return")).rejects.toThrow()
  })
})

describe("checkout address error re-render", () => {
  it("re-renders submitted values on invalid address instead of redirecting", async () => {
    const form = new FormData()
    for (const [key, value] of Object.entries({
      action: "address",
      email: "a@example.com",
      addressLine1: "Main 1",
      city: "Berlin",
      country: "",
      postalCode: "!",
    }))
      form.set(key, value)
    api.cart.get.mockResolvedValue({
      cart: {
        currency: "EUR",
        lines: [
          {
            variant: "v1",
            lineKey: "",
            name: "Item",
            sku: "s",
            quantity: 1,
            unitPrice: 100,
            gross: 100,
            available: true,
            personalization: {},
            labels: {},
            images: [],
          },
        ],
        couponCodes: [],
        discounts: [],
        tipPercent: null,
        totals: { subtotal: 100, discount: 0, shipping: 0, tax: 0, gross: 100 },
        shippingAddress: null,
        billingAddress: null,
        deliveryCountries: null,
        needsShipping: false,
        shippingOptions: [],
        paymentMethods: [],
        version: 1,
      },
    })
    api.account.company.get.mockResolvedValue({ companies: [] })
    api.account.credit.get.mockResolvedValue({ balance: 0 })
    const Astro = context("", form)
    Astro.request.method = "POST"
    Astro.url = new URL("https://shop.test/checkout")
    const result = await handleCheckoutPage(Astro, "checkout")
    if (!("view" in result) || result.view !== "checkout") throw new Error("expected checkout view")
    expect(result.props.marketingEmail).toBeNull()
    expect(result.props.checkout?.address.addressLine1).toBe("Main 1")
    expect(result.props.checkout?.address.postalCode).toBe("!")
    expect(result.props.fieldErrors).toEqual({
      country: "This field is required.",
      postalCode: "Enter a valid postal code.",
    })
    expect(api.cart.setAddress).not.toHaveBeenCalled()
  })

  it("keeps the saved cart address when a failed place step re-renders the page", async () => {
    api.cart.get.mockResolvedValue({
      cart: {
        currency: "EUR",
        email: "saved@example.com",
        shippingAddress: { addressLine1: "Saved 1", city: "Hamburg", country: "DE" },
        billingAddress: null,
        lines: [
          {
            variant: "v1",
            lineKey: "",
            name: "Item",
            sku: "s",
            quantity: 1,
            unitPrice: 100,
            gross: 100,
            available: true,
            personalization: {},
            labels: {},
            images: [],
          },
        ],
        couponCodes: [],
        discounts: [],
        tipPercent: null,
        totals: { subtotal: 100, discount: 0, shipping: 0, tax: 0, gross: 100 },
        shippingOptions: [],
        paymentMethods: [{ code: "card", name: "Card", fee: 0 }],
        version: 1,
      },
    })
    api.checkout.reserve.mockRejectedValueOnce(
      new RpcError("INVALID_INPUT", { message: "required checkout field missing: phone" }),
    )
    api.account.company.get.mockResolvedValue({ companies: [] })
    api.account.credit.get.mockResolvedValue({ balance: 0 })
    api.account.consent.get.mockResolvedValue({ marketingEmail: true })
    const form = new FormData()
    form.set("action", "place")
    form.set("paymentMethod", "card")
    const Astro = context("", form)
    Astro.request.method = "POST"
    Astro.url = new URL("https://shop.test/checkout")
    const result = await handleCheckoutPage(Astro, "checkout")
    if (!("view" in result) || result.view !== "checkout") throw new Error("expected checkout view")
    expect(result.props.errorMessage).toBe("Check the address fields and try again.")
    expect(result.props.marketingEmail).toBe(true)
    expect(result.props.checkout?.email).toBe("saved@example.com")
    expect(result.props.checkout?.address.addressLine1).toBe("Saved 1")
    expect(result.props.checkout?.address.city).toBe("Hamburg")
  })
})
