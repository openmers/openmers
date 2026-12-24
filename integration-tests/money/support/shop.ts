import { randomBytes } from "node:crypto"
import type { Outside } from "./outside"
import type { RunningShop } from "./servers"

// biome-ignore lint/suspicious/noExplicitAny: tests read nested response fields loosely
export type Json = Record<string, any>

/** One browser: keeps its cookies and always comes from the same address. */
export function browser(shop: RunningShop) {
  const jar = new Map<string, string>()
  const call = async (path: string, input: unknown = {}, headers: Record<string, string> = {}) => {
    const res = await fetch(`${shop.url}/rpc/${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        ...headers,
      },
      body: JSON.stringify(input),
    })
    for (const cookie of res.headers.getSetCookie()) {
      const [pair = ""] = cookie.split(";")
      const at = pair.indexOf("=")
      jar.set(pair.slice(0, at), pair.slice(at + 1))
    }
    return { status: res.status, json: (await res.json()) as Json }
  }
  /** For steps that must succeed. */
  const must = async (path: string, input?: unknown, headers?: Record<string, string>) => {
    const { status, json } = await call(path, input, headers)
    if (status !== 200) throw new Error(`${path} answered ${status}: ${JSON.stringify(json)}`)
    return json
  }
  const cookies = () => [...jar].map(([name, value]) => ({ name, value }))
  return { call, must, cookies }
}

/** A merchant opens the shop on an empty database, through the admin API only. */
export async function openShop(shop: RunningShop, outside: Outside) {
  const admin = browser(shop)
  const owner = { email: "owner@example.com", password: randomBytes(12).toString("hex") }
  await admin.must("admin/setup/create", {
    ...owner,
    name: "Owner",
    store: { country: "DE", currency: "EUR", lang: "en", timezone: "Europe/Berlin" },
  })
  await admin.must("admin/auth/login", owner)
  await admin.must("admin/shippingMethods/create", {
    name: "Parcel",
    calculatorCode: "flat",
    calculatorArgs: { amount: 500 },
    taxCategoryCode: "standard",
  })
  await admin.must("admin/paymentMethods/create", {
    code: "card",
    name: "Card",
    handlerCode: "stripe",
    handlerArgs: { mode: "sandbox" },
  })
  for (const [name, value] of [
    ["secretKey", "sk_test_fake"],
    ["webhookSecret", "stripe-test-signing-secret"],
  ]) {
    await admin.must("admin/paymentCredentials/set", { handlerCode: "stripe", name, value })
  }

  return shopOf(shop, outside, admin)
}

/** A shop an earlier version left behind (`fixtures/`), opened with the owner it was made with. */
export async function reopenShop(shop: RunningShop, outside: Outside) {
  const admin = browser(shop)
  const owner = { email: "owner@example.com", password: "upgrade-test-owner" }
  await admin.must("admin/auth/login", owner)
  return shopOf(shop, outside, admin)
}

async function shopOf(shop: RunningShop, outside: Outside, admin: ReturnType<typeof browser>) {
  // setup made the warehouse and the base price list
  const [location] = (await admin.must("admin/stock/locations/list")) as unknown as Json[]
  const [list] = (await admin.must("admin/priceLists/list")) as unknown as Json[]
  const methods = await admin.must("admin/shippingMethods/list")
  const shipping = (methods.items ?? methods)[0] as Json
  const before = await admin.must("admin/products/list", {})
  let products = before.items.length
  return {
    admin,
    /** A physical product at 40.00 EUR with `stock` pieces; returns its variant. */
    async product(stock: number): Promise<string> {
      const n = ++products
      const { publicId } = await admin.must("admin/products/create", {
        status: "active",
        translations: [{ lang: "en", name: `Shirt ${n}`, slug: `shirt-${n}` }],
        variants: [{ sku: `SHIRT-${n}`, taxCategoryCode: "standard" }],
      })
      const { variants } = await admin.must("admin/products/get", { publicId })
      const variantPublicId = variants[0].publicId as string
      await admin.must("admin/prices/set", {
        priceListPublicId: list?.publicId,
        items: [{ variantPublicId, amount: 4000 }],
      })
      await admin.must("admin/stock/levels/adjust", {
        variantPublicId,
        locationPublicId: location?.publicId,
        delta: stock,
      })
      return variantPublicId
    },
    /** A guest with the product in the cart, an address and a delivery method chosen. */
    async buyer(variant: string, email: string) {
      const guest = browser(shop)
      await guest.must("shop/cart/addLine", { variant, quantity: 1 })
      await guest.must("shop/cart/setAddress", {
        email,
        shipping: {
          firstName: "Ada",
          lastName: "Lovelace",
          addressLine1: "Street 1",
          city: "Berlin",
          postalCode: "10115",
          country: "DE",
        },
      })
      await guest.must("shop/cart/setShippingMethod", { method: shipping.publicId })
      return {
        ...guest,
        reserve: (key = randomBytes(8).toString("hex")) =>
          guest.call(
            "shop/checkout/reserve",
            { paymentMethod: "card", email },
            { "idempotency-key": key },
          ),
        /** The browser comes back from the payment page. */
        back: (reservation: string) => guest.must("shop/checkout/return", { reservation }),
      }
    },
    /** The provider reports what happened on the payment page; answers the shop's status code. */
    async notify(reservation: string, kind: "payment" | "refund" = "payment"): Promise<number> {
      const { body, headers } = outside.payment(reservation).event(kind)
      const res = await fetch(`${shop.url}/hooks/payments/card`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body,
      })
      return res.status
    },
    order: async (id: string) => (await admin.must("admin/orders/get", { id })).order as Json,
    stockOf: async (variantPublicId: string) => {
      const [level] = (await admin.must("admin/stock/levels/get", {
        variantPublicId,
      })) as unknown as Json[]
      return level
    },
  }
}
