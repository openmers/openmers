import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { runOutboxOnce } from "../../jobs"
import { createUnsubscribeSigner } from "../customers"
import type { EmailMessage } from "../notify"
import { base, NOW, one, run } from "../notify/__testing__/notifyHarness"
import {
  CAMPAIGN_PAGE,
  createCampaign,
  createCampaignHandlers,
  deleteCampaign,
  getCampaign,
  previewCampaignRecipients,
  queueCampaign,
  sendCampaignTest,
  stopCampaign,
  updateCampaign,
} from "./index"

const MINUTE = 60_000

async function setup(getDb: Parameters<typeof base>[0], customers: number) {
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
    body: '<p>Hi <a href="/c/spring">see</a></p><img src="/media/a.png">',
    now: NOW,
  })
  const ref = { channelId: s.channel, publicId: draft.publicId }
  const handlers = createCampaignHandlers(delivery)
  const tick = async (now: number) => {
    while ((await runOutboxOnce(platform, handlers, { now, limit: 200 })).claimed > 0);
  }
  return { db, platform, ref, sent, dead, delivery, tick }
}

describeOnTargets("sending an e-mail campaign", (getDb) => {
  it("sends page by page to those who agreed and are still reachable", async () => {
    const t = await setup(getDb, CAMPAIGN_PAGE + 5)
    run(t.db, "UPDATE customers SET email_bounced_at = 1 WHERE public_id = 'cus_mail1'")
    run(
      t.db,
      `DELETE FROM customer_channels
       WHERE customer_id = (SELECT id FROM customers WHERE public_id = 'cus_mail2')`,
    )
    expect(await previewCampaignRecipients(t.platform, t.ref)).toMatchObject({ count: 103 })

    const started = await queueCampaign(t.platform, t.ref, NOW, t.delivery)
    expect(started).toMatchObject({
      queued: 103,
      campaign: { status: "queued", pendingCount: 103 },
    })
    await expect(queueCampaign(t.platform, t.ref, NOW, t.delivery)).rejects.toMatchObject({
      code: "INVALID_STATE",
    })
    await expect(updateCampaign(t.platform, t.ref, { name: "No", now: NOW })).rejects.toMatchObject(
      { code: "INVALID_STATE" },
    )
    await expect(deleteCampaign(t.platform, t.ref)).rejects.toMatchObject({ code: "INVALID_STATE" })

    await t.tick(NOW)
    expect(t.sent).toHaveLength(100)
    expect(await getCampaign(t.platform, t.ref)).toMatchObject({ status: "queued", sentCount: 100 })
    // One of the last three says no while waiting.
    run(
      t.db,
      `UPDATE customer_consent_state SET status = 'withdrawn'
       WHERE customer_id = (SELECT id FROM customers WHERE public_id = 'cus_mail105')`,
    )
    await t.tick(NOW + MINUTE)
    await t.tick(NOW + 2 * MINUTE)
    expect(new Set(t.sent.map((mail) => mail.to)).size).toBe(102)
    expect(await getCampaign(t.platform, t.ref)).toMatchObject({
      status: "sent",
      recipientCount: 102,
      sentCount: 102,
      pendingCount: 0,
    })
    expect(one(t.db, "SELECT count(*) FROM audit_log WHERE action = 'emailCampaigns:queue'")).toBe(
      1,
    )

    const [mail] = t.sent
    expect(mail?.html).toContain('href="https://shop.example/c/spring"')
    expect(mail?.html).toContain('src="https://shop.example/media/a.png"')
    expect(mail?.html).toContain("https://shop.example/unsubscribe?token=")
    expect(mail?.text).toContain("Unsubscribe")
    expect(mail?.headers).toHaveProperty("List-Unsubscribe")
  })

  it("hands nobody out twice and counts skipped and given-up mails", async () => {
    const t = await setup(getDb, 3)
    await queueCampaign(t.platform, t.ref, NOW, t.delivery)
    // the first job stops half-way and runs again
    await runOutboxOnce(t.platform, createCampaignHandlers(t.delivery), { now: NOW, limit: 1 })
    run(t.db, "UPDATE outbox SET status = 'pending' WHERE event = 'email_campaign.fanout'")
    run(
      t.db,
      `UPDATE customer_consent_state SET status = 'withdrawn'
       WHERE customer_id = (SELECT id FROM customers WHERE public_id = 'cus_mail1')`,
    )
    t.dead.add("m2@x.test")
    await t.tick(NOW)
    expect(t.sent.map((mail) => mail.to)).toEqual(["m3@x.test"])
    expect(await getCampaign(t.platform, t.ref)).toMatchObject({
      status: "queued",
      pendingCount: 1,
    })
    expect(one(t.db, "SELECT error FROM notification_log WHERE status = 'failed'")).not.toContain(
      "m2",
    )

    run(t.db, "UPDATE outbox SET status = 'dead' WHERE status = 'failed'")
    expect(await getCampaign(t.platform, t.ref)).toMatchObject({
      status: "sent",
      sentCount: 1,
      skippedCount: 1,
      failedCount: 1,
    })
  })

  it("mails nobody else once it is stopped", async () => {
    const t = await setup(getDb, CAMPAIGN_PAGE + 5)
    const refused = { code: "INVALID_STATE" }
    await expect(stopCampaign(t.platform, t.ref, NOW)).rejects.toMatchObject(refused)
    await queueCampaign(t.platform, t.ref, NOW, t.delivery)
    await t.tick(NOW)
    expect(await stopCampaign(t.platform, t.ref, NOW)).toMatchObject({
      status: "stopped",
      sentCount: 100,
      pendingCount: 0,
    })
    await t.tick(NOW + MINUTE)
    expect(t.sent).toHaveLength(100)
    await expect(stopCampaign(t.platform, t.ref, NOW)).rejects.toMatchObject(refused)
    expect(one(t.db, "SELECT count(*) FROM audit_log WHERE action = 'emailCampaigns:stop'")).toBe(1)
  })

  it("does not start without a sender, an address or anyone to write to", async () => {
    const t = await setup(getDb, 1)
    const { email: _, ...noSender } = t.delivery
    const refused = { code: "INVALID_STATE" }
    await expect(queueCampaign(t.platform, t.ref, NOW, noSender)).rejects.toMatchObject(refused)
    await expect(
      queueCampaign(t.platform, t.ref, NOW, { ...t.delivery, urls: {} }),
    ).rejects.toMatchObject(refused)

    expect(await sendCampaignTest(t.platform, t.ref, "me@shop.example", t.delivery)).toEqual({
      status: "sent",
    })
    expect(t.sent.map((mail) => mail.to)).toEqual(["me@shop.example"])

    run(t.db, "UPDATE customers SET state = 'disabled' WHERE public_id = 'cus_mail1'")
    await expect(queueCampaign(t.platform, t.ref, NOW, t.delivery)).rejects.toMatchObject(refused)
    expect(await getCampaign(t.platform, t.ref)).toMatchObject({ status: "draft" })
  })
})
