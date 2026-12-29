import { runOutboxOnce } from "../../../jobs"
import { createUnsubscribeSigner } from "../../customers"
import type { EmailMessage } from "../../notify"
import { base, NOW, run } from "../../notify/__testing__/notifyHarness"
import { createCampaign, createCampaignHandlers } from "../index"

/** A shop with `customers` subscribers (`cus_mail1`, …), one draft campaign and a mail service that records. */
export async function campaignSetup(getDb: Parameters<typeof base>[0], customers: number) {
  const { db, platform, s } = base(getDb)
  run(
    db,
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
     SELECT 'cus_mail' || i, 'm' || i || '@x.test', 'm' || i || '@x.test', 'import', 1, 1 FROM n`,
    customers,
  )
  const mailed = "SELECT id FROM customers WHERE public_id LIKE 'cus_mail%'"
  run(
    db,
    `INSERT INTO customer_channels (customer_id, channel_id, created_at)
     SELECT id, ?, 1 FROM (${mailed})`,
    s.channel,
  )
  run(
    db,
    `INSERT INTO customer_consent_state (customer_id, channel, purpose, status, updated_at)
     SELECT id, 'email', 'marketing', 'granted', 1 FROM (${mailed})`,
  )
  const sent: EmailMessage[] = []
  const dead = new Set<string>()
  const delivery = {
    from: "hello@shop.example",
    email: {
      send: async (message: EmailMessage) => {
        if (dead.has(message.to)) throw new Error(`refused ${message.to}`)
        sent.push(message)
        return { providerId: "p" }
      },
    },
    unsubscribe: createUnsubscribeSigner("test-auth-secret-0123456789abcdef0123"),
    urls: { publicUrl: "https://shop.example" },
  }
  const draft = await createCampaign(platform, {
    channelId: s.channel,
    name: "Spring",
    subject: "Spring sale",
    blocks: [
      { type: "text", html: '<p>Hi <a href="/c/spring">see</a></p><img src="/media/a.png">' },
    ],
    now: NOW,
  })
  const ref = { channelId: s.channel, publicId: draft.publicId }
  const handlers = createCampaignHandlers(delivery)
  const tick = async (now: number) => {
    while ((await runOutboxOnce(platform, handlers, { now, limit: 200 })).claimed > 0);
  }
  return { db, platform, ref, sent, dead, delivery, tick }
}
