import { RpcError } from "@openmers/contract/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { type CheckoutPageContext, handleCheckoutPage } from "./checkoutPage"

const api = vi.hoisted(() => ({
  checkout: { reserve: vi.fn(), cart: vi.fn(), fields: vi.fn(async () => ({ items: [] })) },
  cart: { get: vi.fn() },
  account: { company: { get: vi.fn() }, credit: { get: vi.fn() } },
}))

vi.mock("./api", () => ({
  createShopApi: () => api,
  getChannelInfo: async () => ({ code: "main", type: "b2b", defaultLang: "en", langs: ["en"] }),
}))

function cart(gross: number) {
  return {
    cart: {
      currency: "EUR",
      lines: [
        {
          variant: "v1",
          lineKey: "",
          name: "Item",
          sku: "s",
          quantity: 1,
          unitPrice: gross,
          gross,
          available: true,
          personalization: {},
          labels: {},
          images: [],
        },
      ],
      couponCodes: [],
      discounts: [],
      tipPercent: null,
      totals: { subtotal: gross, discount: 0, shipping: 0, tax: 0, gross },
      shippingAddress: null,
      billingAddress: null,
      deliveryCountries: null,
      needsShipping: false,
      shippingOptions: [],
      paymentMethods: [{ code: "card", name: "Card", fee: 0 }],
      version: 1,
    },
  }
}

function context(url: string, formData?: FormData): CheckoutPageContext {
  return {
    request: {
      method: formData ? "POST" : "GET",
      headers: new Headers(),
      formData: async () => formData ?? new FormData(),
    },
    url: new URL(url),
    params: {},
    response: { status: 200, headers: new Headers() },
    redirect: (location, status) => new Response(null, { status, headers: { location } }),
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  api.account.company.get.mockResolvedValue({
    companies: [
      { id: "com_a", name: "A", status: "approved", role: "buyer" },
      { id: "com_b", name: "B", status: "approved", role: "buyer" },
    ],
  })
  api.account.credit.get.mockResolvedValue({ balance: 0 })
  api.cart.get.mockResolvedValue(cart(10000))
  api.checkout.cart.mockImplementation(async ({ company }: { company: string }) =>
    cart(company === "com_a" ? 9000 : 11000),
  )
})

async function render(url: string) {
  const result = await handleCheckoutPage(context(url), "checkout")
  if (!("view" in result) || result.view !== "checkout") throw new Error("expected checkout view")
  return result.props.checkout
}

describe("checkout prices for the chosen company", () => {
  it("renders the preselected company's prices, not the company-less cart", async () => {
    const checkout = await render("https://shop.test/checkout")
    expect(api.checkout.cart).toHaveBeenCalledWith({ company: "com_a" })
    expect(api.cart.get).not.toHaveBeenCalled()
    expect(checkout?.summary.totals.totalMinor).toBe(9000)
    expect(checkout?.companyOptions.find((o) => o.selected)?.id).toBe("com_a")
  })

  it("renders the company from the query string with its own prices", async () => {
    const checkout = await render("https://shop.test/checkout?company=com_b")
    expect(api.checkout.cart).toHaveBeenCalledWith({ company: "com_b" })
    expect(checkout?.summary.totals.totalMinor).toBe(11000)
    expect(checkout?.companyOptions.find((o) => o.selected)?.id).toBe("com_b")
  })

  it("ignores an unknown company in the query string", async () => {
    await render("https://shop.test/checkout?company=com_x")
    expect(api.checkout.cart).toHaveBeenCalledWith({ company: "com_a" })
  })

  it("sends the shown total and keeps the company when reserve refuses it", async () => {
    api.checkout.reserve.mockRejectedValueOnce(new RpcError("CART_CHANGED"))
    const form = new FormData()
    for (const [key, value] of Object.entries({
      action: "place",
      paymentMethod: "card",
      company: "com_b",
      total: "9000",
    }))
      form.set(key, value)
    const result = await handleCheckoutPage(context("https://shop.test/checkout", form), "checkout")
    expect(api.checkout.reserve).toHaveBeenCalledWith(
      expect.objectContaining({ company: "com_b", total: 9000 }),
    )
    if (!("response" in result)) throw new Error("expected redirect")
    expect(result.response.headers.get("location")).toBe(
      "/checkout?error=cart_changed&company=com_b",
    )
  })
})
