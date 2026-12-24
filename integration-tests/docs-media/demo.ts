import { randomBytes } from "node:crypto"
import type { Page } from "playwright-core"
import type { RunningShop } from "../money/support/servers"
import { browser, type Json } from "../money/support/shop"

export type Lang = "en" | "tr"

type Goods = { name: string; price: number; stock: number; color: string; shape: Shape }
type Shape = "mug" | "bag" | "pot"
type Demo = {
  name: string
  store: { country: string; currency: string; lang: string; timezone: string }
  goods: Goods[]
  collection: string
  parcel: string
  cash: string
  people: [string, string, string][]
  address: Json
}

const DEMO: Record<Lang, Demo> = {
  en: {
    name: "North Coffee",
    store: { country: "DE", currency: "EUR", lang: "en", timezone: "Europe/Berlin" },
    goods: [
      { name: "House blend, 250 g", price: 1290, stock: 48, color: "#7a4a2b", shape: "bag" },
      { name: "Ethiopia Guji, 250 g", price: 1690, stock: 22, color: "#c2613b", shape: "bag" },
      { name: "Stoneware mug", price: 1850, stock: 35, color: "#3f6f73", shape: "mug" },
      { name: "Travel mug", price: 2490, stock: 4, color: "#2f3e5c", shape: "mug" },
      { name: "Moka pot", price: 3900, stock: 12, color: "#8b8f94", shape: "pot" },
    ],
    collection: "Coffee beans",
    parcel: "Parcel",
    cash: "Cash on delivery",
    people: [
      ["Emma", "Weber", "emma@example.com"],
      ["Noah", "Fischer", "noah@example.com"],
      ["Mia", "Schulz", "mia@example.com"],
    ],
    address: {
      addressLine1: "Lindenstrasse 12",
      city: "Berlin",
      postalCode: "10969",
      country: "DE",
    },
  },
  tr: {
    name: "Kuzey Kahve",
    store: { country: "TR", currency: "TRY", lang: "tr", timezone: "Europe/Istanbul" },
    goods: [
      { name: "Ev harmanı, 250 g", price: 32000, stock: 48, color: "#7a4a2b", shape: "bag" },
      { name: "Etiyopya Guji, 250 g", price: 42000, stock: 22, color: "#c2613b", shape: "bag" },
      { name: "Seramik kupa", price: 45000, stock: 35, color: "#3f6f73", shape: "mug" },
      { name: "Termos kupa", price: 69000, stock: 4, color: "#2f3e5c", shape: "mug" },
      { name: "Moka pot", price: 95000, stock: 12, color: "#8b8f94", shape: "pot" },
    ],
    collection: "Çekirdek kahveler",
    parcel: "Standart kargo",
    cash: "Kapıda ödeme",
    people: [
      ["Elif", "Aydın", "elif@example.com"],
      ["Mert", "Şahin", "mert@example.com"],
      ["Zeynep", "Koç", "zeynep@example.com"],
    ],
    address: {
      addressLine1: "Moda Caddesi 12",
      city: "İstanbul",
      district: "Kadıköy",
      state: "İstanbul",
      postalCode: "34710",
      country: "TR",
    },
  },
}

const SHAPES: Record<Shape, string> = {
  mug: '<rect x="250" y="250" width="260" height="300" rx="36" fill="C"/><path d="M510 310h50a80 80 0 0 1 0 170h-50" fill="none" stroke="C" stroke-width="36"/>',
  bag: '<path d="M250 220h300l20 380H230z" fill="C"/><rect x="250" y="190" width="300" height="46" rx="8" fill="C" opacity=".75"/><rect x="310" y="330" width="180" height="150" rx="12" fill="#fff" opacity=".9"/>',
  pot: '<path d="M280 390h240l40 210H240z" fill="C"/><path d="M290 380h220l-30-170H320z" fill="C" opacity=".8"/><circle cx="400" cy="190" r="22" fill="#222"/><path d="M520 250h80v150" fill="none" stroke="#222" stroke-width="30"/>',
}

async function picture(page: Page, { shape, color }: Goods): Promise<Buffer> {
  await page.setContent(
    `<body style="margin:0"><svg width="800" height="800" viewBox="0 0 800 800" style="background:#f3efe9">${SHAPES[shape].replaceAll("C", color)}</svg>`,
  )
  return page.locator("svg").screenshot({ type: "png" })
}

export const slug = (name: string) =>
  name
    .toLowerCase()
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replaceAll(" ", "-")

/** Opens a small coffee shop through the admin API; returns the owner's session cookies. */
export async function openDemoShop(shop: RunningShop, lang: Lang, canvas: Page) {
  const demo = DEMO[lang]
  const admin = browser(shop)
  const owner = { email: "owner@example.com", password: randomBytes(12).toString("hex") }
  const name = lang === "tr" ? "Deniz" : "Alex"
  await admin.must("admin/setup/create", { ...owner, name, store: demo.store })
  await admin.must("admin/auth/login", owner)
  const [channel] = (await admin.must("admin/channels/list")) as unknown as Json[]
  const { version } = await admin.must("admin/channels/get", { id: channel?.id })
  const { currency, lang: main, timezone } = demo.store
  await admin.must("admin/channels/update", {
    id: channel?.id,
    version,
    statementName: demo.name,
    defaultCurrency: currency,
    currencies: [currency, lang === "tr" ? "EUR" : "USD"],
    defaultLang: main,
    langs: [main],
    timezone,
  })
  const [list] = (await admin.must("admin/priceLists/list")) as unknown as Json[]
  const [location] = (await admin.must("admin/stock/locations/list")) as unknown as Json[]
  const method = await admin.must("admin/shippingMethods/create", {
    name: demo.parcel,
    calculatorCode: "flat",
    calculatorArgs: { amount: lang === "tr" ? 7900 : 490 },
    taxCategoryCode: "standard",
  })
  await admin.must("admin/paymentMethods/create", {
    code: "cod",
    name: demo.cash,
    handlerCode: "cashOnDelivery",
    handlerArgs: {},
  })

  await admin.must("admin/roles/create", {
    code: "order-staff",
    name: lang === "tr" ? "Sipariş ekibi" : "Order staff",
    permissions: ["orders:read", "orders:write", "customers:read"],
  })

  const variants: string[] = []
  for (const goods of demo.goods) {
    const file = await picture(canvas, goods)
    const ticket = await admin.must("admin/media/create", {
      mime: "image/png",
      bytes: file.length,
      fileName: `${slug(goods.name)}.png`,
    })
    const sent = await fetch(new URL(ticket.uploadUrl, shop.url), {
      method: "PUT",
      headers: ticket.headers,
      body: new Uint8Array(file),
    })
    if (!sent.ok) throw new Error(`the picture was not stored: ${sent.status}`)
    await admin.must("admin/media/confirm", { id: ticket.id })
    const { publicId } = await admin.must("admin/products/create", {
      status: "active",
      translations: [{ lang, name: goods.name, slug: slug(goods.name) }],
      variants: [{ sku: slug(goods.name).toUpperCase().slice(0, 20), taxCategoryCode: "standard" }],
    })
    await admin.must("admin/products/media/set", { publicId, mediaIds: [ticket.id] })
    const { variants: made } = await admin.must("admin/products/get", { publicId })
    const variantPublicId = made[0].publicId as string
    variants.push(variantPublicId)
    await admin.must("admin/prices/set", {
      priceListPublicId: list?.publicId,
      items: [{ variantPublicId, amount: goods.price }],
    })
    await admin.must("admin/stock/levels/adjust", {
      variantPublicId,
      locationPublicId: location?.publicId,
      delta: goods.stock,
    })
  }

  for (const [at, [firstName, lastName, email]] of demo.people.entries()) {
    const guest = browser(shop)
    const phone = lang === "tr" ? "+90 532 000 00 00" : "+49 30 000000"
    const shipping = { firstName, lastName, phone, ...demo.address }
    await guest.must("shop/cart/addLine", { variant: variants[at], quantity: at + 1 })
    await guest.must("shop/cart/setAddress", { email, shipping })
    await guest.must("shop/cart/setShippingMethod", { method: method.publicId })
    const order = { paymentMethod: "cod", email }
    await guest.must("shop/checkout/reserve", order, {
      "idempotency-key": randomBytes(8).toString("hex"),
    })
  }
  await admin.must("admin/promotions/create", {
    name: lang === "tr" ? "Kış indirimi %15" : "Winter 15% off",
    enabled: false,
    actions: [{ code: "linePercent", args: { bp: 1500 } }],
  })
  await reportsCount(admin, demo.people.length)
  return admin.cookies()
}

/** The reports are filled in the background; the start screen must show the same numbers every time. */
async function reportsCount(admin: ReturnType<typeof browser>, orders: number) {
  const range = { from: "2026-12-01", to: "2026-12-31" }
  for (let tries = 0; tries < 60; tries++) {
    const { currencies } = await admin.must("admin/reports/overview", range)
    if (currencies[0]?.current.orderCount === orders) return
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error("the reports did not count the demo orders")
}
