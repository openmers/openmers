import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, setup } from "../customers/merge/__testing__/seed"
import {
  createCampaign,
  deleteCampaign,
  EMAIL_CAMPAIGN_SEND_EVENT,
  EmailCampaignError,
  getCampaign,
  listCampaigns,
  previewCampaignRecipients,
  queueCampaign,
  updateCampaign,
} from "./index"

function grantMarketing(s: Awaited<ReturnType<typeof setup>>, customerId: number) {
  s.conn
    .prepare(
      `INSERT INTO customer_consent_state (customer_id, channel, purpose, status, updated_at)
       VALUES (?, 'email', 'marketing', 'granted', ?)`,
    )
    .run(customerId, NOW)
}

describe("email campaigns", () => {
  it("creates, validates, updates, lists, gets and deletes a draft", async () => {
    const s = await setup()
    await expect(
      createCampaign(s.platform, { name: "Sale", subject: "  ", body: "Hi", now: NOW }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    const created = await createCampaign(s.platform, {
      name: "  Sale  ",
      subject: "Big sale",
      body: "Hello there",
      now: NOW,
    })
    expect(created).toMatchObject({
      name: "Sale",
      subject: "Big sale",
      status: "draft",
      recipientCount: 0,
    })
    expect(created.publicId.startsWith("cmp_")).toBe(true)

    const updated = await updateCampaign(s.platform, created.publicId, {
      subject: "Bigger sale",
      now: NOW + 1,
    })
    expect(updated.subject).toBe("Bigger sale")
    expect(updated.updatedAt).toBe(NOW + 1)
    expect(await listCampaigns(s.platform)).toHaveLength(1)
    expect((await getCampaign(s.platform, created.publicId)).body).toBe("Hello there")

    await deleteCampaign(s.platform, created.publicId)
    expect(await listCampaigns(s.platform)).toHaveLength(0)
    await expect(getCampaign(s.platform, created.publicId)).rejects.toBeInstanceOf(
      EmailCampaignError,
    )
  })

  it("queues one outbox message per consented customer and locks the campaign", async () => {
    const s = await setup()
    const consented = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const other = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const bounced = insertCustomer(s.conn, { channelIds: [s.channelId] })
    grantMarketing(s, consented.id)
    grantMarketing(s, bounced.id)
    s.conn.prepare("UPDATE customers SET email_bounced_at = ? WHERE id = ?").run(NOW, bounced.id)
    expect(other.id).toBeGreaterThan(0)

    const created = await createCampaign(s.platform, {
      name: "Sale",
      subject: "Big sale",
      body: "Hello there",
      now: NOW,
    })
    const result = await queueCampaign(s.platform, created.publicId, NOW + 2)
    expect(result.queued).toBe(1)
    expect(result.campaign).toMatchObject({ status: "queued", recipientCount: 1 })

    const rows = s.conn
      .prepare("SELECT kind, event, payload FROM outbox WHERE event = ?")
      .all(EMAIL_CAMPAIGN_SEND_EVENT) as { kind: string; event: string; payload: string }[]
    expect(rows).toHaveLength(1)
    expect(rows[0]?.kind).toBe("notify")
    expect(JSON.parse(rows[0]?.payload as string)).toEqual({
      campaign: created.publicId,
      recipient: `${consented.publicId}@example.com`,
    })

    await expect(queueCampaign(s.platform, created.publicId, NOW + 3)).rejects.toMatchObject({
      code: "INVALID_STATE",
    })
    await expect(
      updateCampaign(s.platform, created.publicId, { name: "Nope", now: NOW + 4 }),
    ).rejects.toMatchObject({ code: "INVALID_STATE" })
    await expect(deleteCampaign(s.platform, created.publicId)).rejects.toMatchObject({
      code: "INVALID_STATE",
    })
  })

  it("previews recipient count and sample respecting consent and matching the queued count", async () => {
    const s = await setup()
    const consentedIds: number[] = []
    for (let i = 0; i < 12; i++) {
      const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
      grantMarketing(s, c.id)
      consentedIds.push(c.id)
    }
    const notConsented = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const revoked = insertCustomer(s.conn, { channelIds: [s.channelId] })
    grantMarketing(s, revoked.id)
    s.conn
      .prepare(
        `UPDATE customer_consent_state SET status = 'withdrawn'
         WHERE customer_id = ? AND channel = 'email' AND purpose = 'marketing'`,
      )
      .run(revoked.id)
    expect(notConsented.id).toBeGreaterThan(0)

    const created = await createCampaign(s.platform, {
      name: "Sale",
      subject: "Big sale",
      body: "Hello there",
      now: NOW,
    })
    const preview = await previewCampaignRecipients(s.platform, created.publicId)
    expect(preview.count).toBe(consentedIds.length)
    expect(preview.sample).toHaveLength(10)
    for (const email of preview.sample) {
      expect(email).toMatch(/@example\.com$/)
    }
    const excluded = s.conn
      .prepare("SELECT public_id FROM customers WHERE id IN (?, ?)")
      .all(notConsented.id, revoked.id) as { public_id: string }[]
    for (const row of excluded) {
      expect(preview.sample).not.toContain(`${row.public_id}@example.com`)
    }

    const queued = await queueCampaign(s.platform, created.publicId, NOW + 2)
    expect(preview.count).toBe(queued.queued)
    expect(queued.campaign.recipientCount).toBe(preview.count)
  })
})
