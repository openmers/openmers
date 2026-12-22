import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { getGuestOrder } from "../../orders/queries/getGuestOrder"
import {
  base,
  enqueueOrderPlaced,
  eventJob,
  handlerFor,
  NOW,
  notifyJob,
  run,
} from "../__testing__/notifyHarness"
import type { EmailMessage } from "../ports/email"
import { createNotifyHandlers } from "./index"
import type { SiteUrls } from "./links"

async function deliverOrderMail(
  getDb: Parameters<typeof base>[0],
  options: { userId?: boolean; urls?: SiteUrls; lang?: string },
) {
  const ctx = base(getDb)
  const { db, platform, s, orderPublicId } = ctx
  run(
    db,
    `INSERT INTO channel_domains (channel_id, domain, is_primary, created_at, updated_at)
     VALUES (?, 'shop.example', 1, ?, ?)`,
    s.channel,
    NOW,
    NOW,
  )
  if (options.userId) {
    const user = run(
      db,
      "INSERT INTO users (name, email, created_at, updated_at) VALUES ('C', 'c1@example.com', ?, ?)",
      NOW,
      NOW,
    )
    db.prepare("UPDATE customers SET user_id = ?").run(user)
  }
  if (options.lang) {
    run(db, "UPDATE channels SET default_lang = 'en', langs = '[\"en\",\"tr\"]'")
    run(db, "UPDATE orders SET lang = ?", options.lang)
  }
  const sent: EmailMessage[] = []
  const handlers = createNotifyHandlers({
    urls: options.urls,
    email: {
      send: async (message) => {
        sent.push(message)
        return { providerId: "prv_1" }
      },
    },
  })
  await enqueueOrderPlaced(platform, "evt_placed", orderPublicId)
  await handlerFor(handlers, "order.placed")(eventJob(db, "order.placed"), { platform, now: NOW })
  await handlerFor(handlers, "notify.send")(notifyJob(db), { platform, now: NOW })
  return { ...ctx, sent }
}

describeOnTargets("guest order link in the order mail", (getDb) => {
  it("a guest gets a primary-domain link whose token opens the order; nothing stores it", async () => {
    const { db, platform, s, orderPublicId, sent } = await deliverOrderMail(getDb, {})
    const message = sent[0]
    const match = /https:\/\/shop\.example\/order\?token=(otk_[A-Za-z0-9_-]+)/.exec(
      message?.text ?? "",
    )
    expect(match).not.toBeNull()
    expect(message?.html).toContain("https://shop.example/order?token=otk_")
    const token = match?.[1] ?? ""
    const order = await getGuestOrder(platform, { token, channelId: s.channel })
    expect(order).not.toBeNull()
    const dump = JSON.stringify([
      db.prepare("SELECT payload FROM outbox").all(),
      db.prepare("SELECT * FROM notification_log").all(),
      db.prepare("SELECT token_hash FROM order_guest_access").all(),
    ])
    expect(dump).not.toContain(token)
    expect(dump).toContain(orderPublicId)
  })

  it("points at the storefront when the API's own host is still the primary domain", async () => {
    const urls = { publicUrl: "https://shop.example", storefrontUrl: "https://store.example" }
    const { sent } = await deliverOrderMail(getDb, { urls })
    expect(sent[0]?.text).toContain("https://store.example/order?token=otk_")
  })

  it.each([
    ["tr", "https://shop.example/tr/order?token=otk_"],
    ["en", "https://shop.example/order?token=otk_"],
    ["fr", "https://shop.example/order?token=otk_"],
  ])("opens the order page in the buyer's language: %s", async (lang, link) => {
    const { sent } = await deliverOrderMail(getDb, { lang })
    expect(sent[0]?.text).toContain(link)
  })

  it("a customer with an account gets no token link", async () => {
    const { db, sent, orderPublicId } = await deliverOrderMail(getDb, { userId: true })
    expect(sent).toHaveLength(1)
    expect(sent[0]?.text).not.toContain("otk_")
    expect(sent[0]?.text).toContain(`https://shop.example/account/orders/${orderPublicId}`)
    expect(db.prepare("SELECT count(*) AS n FROM order_guest_access").get()).toEqual({ n: 0 })
  })
})
