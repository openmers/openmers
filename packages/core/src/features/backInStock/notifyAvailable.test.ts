import { seedProducts } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import type { OutboxJob } from "../../jobs/types"
import { insertCustomer, NOW, setup } from "../customers/merge/__testing__/seed"
import { EMAIL_CONFIRM_EVENT, EMAIL_CONFIRM_TTL_MS } from "../emailConfirm"
import { createBackInStockHandler } from "../notify/handlers/backInStock"
import { confirmBackInStock } from "./confirm"
import { BACK_IN_STOCK_EVENT, notifyBackInStock } from "./notifyAvailable"
import { setBackInStockEnabled } from "./settings"
import { normalizeBackInStockEmail, subscribeBackInStock } from "./subscribe"

async function notifySetup() {
  const s = await setup()
  seedProducts(s.conn, { channelId: s.channelId, count: 2 })
  const variants = s.conn
    .prepare("SELECT id, public_id AS publicId FROM product_variants ORDER BY id")
    .all() as { id: number; publicId: string }[]
  const stock = (variantId: number, onHand: number) =>
    s.conn
      .prepare("UPDATE stock_levels SET on_hand = ?, reserved = 0, safety = 0 WHERE variant_id = ?")
      .run(onHand, variantId)
  for (const v of variants) stock(v.id, 0)
  await setBackInStockEnabled(s.platform, true, NOW, { type: "system" })
  /** Signs up and follows the link of the confirmation mail. */
  const subscribe = async (
    variantId: string,
    email: string,
    locale = "en",
    customerId?: number,
  ) => {
    await subscribeBackInStock(
      s.platform,
      { channelId: s.channelId, variantId, email, locale, customerId },
      NOW,
    )
    const address = { channelId: s.channelId, email: normalizeBackInStockEmail(email) }
    await confirmBackInStock(s.platform, address, NOW)
  }
  const one = (sql: string, ...args: unknown[]) =>
    s.conn
      .prepare(sql)
      .pluck()
      .get(...args)
  const events = () =>
    s.conn
      .prepare("SELECT id, public_id, payload FROM outbox WHERE event = ? ORDER BY id")
      .all(BACK_IN_STOCK_EVENT) as { id: number; public_id: string; payload: string }[]
  const job = (row: { id: number; public_id: string; payload: string }): OutboxJob => ({
    id: row.id,
    publicId: row.public_id,
    kind: "event",
    topic: BACK_IN_STOCK_EVENT,
    payload: JSON.parse(row.payload) as Record<string, unknown>,
    appInstallationId: null,
    attempts: 0,
  })
  return { ...s, variants, stock, subscribe, one, events, job }
}

describe("notifyBackInStock", () => {
  it("notifies a restocked subscription once and never twice", async () => {
    const s = await notifySetup()
    const [a, b] = s.variants as [
      { id: number; publicId: string },
      { id: number; publicId: string },
    ]
    await s.subscribe(a.publicId, "ada@example.com")
    await s.subscribe(b.publicId, "ada@example.com")
    s.stock(a.id, 3)

    expect(await notifyBackInStock(s.platform, { now: NOW + 1 })).toBe(1)
    expect(await notifyBackInStock(s.platform, { now: NOW + 2 })).toBe(0)
    expect(s.events()).toHaveLength(1)
    expect(
      s.one("SELECT notified_at FROM bia_back_in_stock_subscriptions WHERE variant_id = ?", a.id),
    ).toBe(NOW + 1)
    // Still sold out: keeps waiting.
    expect(
      s.one("SELECT notified_at FROM bia_back_in_stock_subscriptions WHERE variant_id = ?", b.id),
    ).toBeNull()
  })

  it("waits until the owner of the address confirms, and drops the request after a week", async () => {
    const s = await notifySetup()
    const [a, b] = s.variants as [
      { id: number; publicId: string },
      { id: number; publicId: string },
    ]
    const ask = (variantId: string, now: number) =>
      subscribeBackInStock(
        s.platform,
        { channelId: s.channelId, variantId, email: "ada@example.com", locale: "en" },
        now,
      )
    const mails = () => s.one("SELECT count(*) FROM outbox WHERE event = ?", EMAIL_CONFIRM_EVENT)
    const rows = () => s.one("SELECT count(*) FROM bia_back_in_stock_subscriptions")
    await ask(a.publicId, NOW)
    await ask(a.publicId, NOW)
    await ask(b.publicId, NOW)
    // one mail an hour, however often the form is sent
    expect(mails()).toBe(1)
    s.stock(a.id, 3)
    expect(await notifyBackInStock(s.platform, { now: NOW })).toBe(0)

    const address = { channelId: s.channelId, email: "ada@example.com" }
    expect(await confirmBackInStock(s.platform, address, NOW)).toBe(true)
    expect(await notifyBackInStock(s.platform, { now: NOW })).toBe(1)
    // a known address is not asked again
    s.stock(a.id, 0)
    await ask(a.publicId, NOW + 2 * 3_600_000)
    expect(mails()).toBe(1)

    s.conn.prepare("UPDATE bia_back_in_stock_subscriptions SET confirmed_at = NULL").run()
    await notifyBackInStock(s.platform, { now: NOW + EMAIL_CONFIRM_TTL_MS })
    expect(rows()).toBe(2)
    await notifyBackInStock(s.platform, { now: NOW + EMAIL_CONFIRM_TTL_MS + 1 })
    expect(rows()).toBe(0)
    expect(await confirmBackInStock(s.platform, address, NOW)).toBe(false)
  })

  it("does nothing while the app is disabled", async () => {
    const s = await notifySetup()
    const v = s.variants[0] as { id: number; publicId: string }
    await s.subscribe(v.publicId, "ada@example.com")
    await setBackInStockEnabled(s.platform, false, NOW, { type: "system" })
    s.stock(v.id, 3)
    expect(await notifyBackInStock(s.platform, { now: NOW })).toBe(0)
    expect(s.events()).toHaveLength(0)
  })

  it("treats a backorderable variant as available and honours the batch limit", async () => {
    const s = await notifySetup()
    const v = s.variants[0] as { id: number; publicId: string }
    await s.subscribe(v.publicId, "a@example.com")
    await s.subscribe(v.publicId, "b@example.com")
    expect(await notifyBackInStock(s.platform, { now: NOW })).toBe(0)
    s.conn.prepare("UPDATE product_variants SET allow_backorder = 1 WHERE id = ?").run(v.id)
    expect(await notifyBackInStock(s.platform, { now: NOW, limit: 1 })).toBe(1)
    expect(await notifyBackInStock(s.platform, { now: NOW })).toBe(1)
  })

  it("re-arms on a new sign-up after the notification", async () => {
    const s = await notifySetup()
    const v = s.variants[0] as { id: number; publicId: string }
    await s.subscribe(v.publicId, "ada@example.com")
    s.stock(v.id, 3)
    expect(await notifyBackInStock(s.platform, { now: NOW + 1 })).toBe(1)
    s.stock(v.id, 0)
    await s.subscribe(v.publicId, "ada@example.com")
    // The first event now finds a re-armed row and sends nothing.
    const [first] = s.events()
    await createBackInStockHandler({})(s.job(first as never), { platform: s.platform, now: NOW })
    expect(s.one("SELECT count(*) FROM outbox WHERE kind = 'notify'")).toBe(0)
    s.stock(v.id, 3)
    expect(await notifyBackInStock(s.platform, { now: NOW + 2 })).toBe(1)
  })

  it("the handler writes one mail to the subscriber with the product link, idempotently", async () => {
    const s = await notifySetup()
    const v = s.variants[0] as { id: number; publicId: string }
    // A known customer without marketing consent still gets the mail they asked for.
    const customer = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const email = `${customer.publicId}@example.com`
    await s.subscribe(v.publicId, email, "tr", customer.id)
    s.stock(v.id, 3)
    await notifyBackInStock(s.platform, { now: NOW })
    const job = s.job(s.events()[0] as never)
    await createBackInStockHandler({})(job, { platform: s.platform, now: NOW })
    await createBackInStockHandler({})(job, { platform: s.platform, now: NOW })
    expect(s.one("SELECT count(*) FROM outbox WHERE kind = 'notify'")).toBe(1)
    const payload = JSON.parse(
      s.one("SELECT payload FROM outbox WHERE kind = 'notify'") as string,
    ) as { type: string; lang: string; recipient: string; data: { url?: string } }
    expect(payload).toMatchObject({ type: "back_in_stock", lang: "tr", recipient: email })
    expect(payload.data.url).toMatch(/^https:\/\/shop\.test\/products\/.+/)
  })

  it("links the channel-override slug and name over the neutral translation", async () => {
    const s = await notifySetup()
    const v = s.variants[0] as { id: number; publicId: string }
    s.conn
      .prepare(
        `INSERT INTO product_translations (product_id, lang, channel_id, name, slug, created_at, updated_at)
         SELECT product_id, (SELECT default_lang FROM channels WHERE id = ?), ?, 'Override name', 'override-slug', ?, ?
         FROM product_variants WHERE id = ?`,
      )
      .run(s.channelId, s.channelId, NOW, NOW, v.id)
    await s.subscribe(v.publicId, "ada@example.com")
    s.stock(v.id, 3)
    await notifyBackInStock(s.platform, { now: NOW })
    await createBackInStockHandler({})(s.job(s.events()[0] as never), {
      platform: s.platform,
      now: NOW,
    })
    const payload = JSON.parse(
      s.one("SELECT payload FROM outbox WHERE kind = 'notify'") as string,
    ) as { data: { url?: string; productName: string } }
    expect(payload.data.url).toBe("https://shop.test/products/override-slug")
    expect(payload.data.productName).toBe("Override name")
  })
})
