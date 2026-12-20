import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, setup } from "../customers/merge/__testing__/seed"
import { createCampaign, EMAIL_CAMPAIGN_SEND_EVENT, queueCampaign } from "./index"

function grantMarketing(s: Awaited<ReturnType<typeof setup>>, customerId: number) {
  s.conn
    .prepare(
      `INSERT INTO customer_consent_state (customer_id, channel, purpose, status, updated_at)
       VALUES (?, 'email', 'marketing', 'granted', ?)`,
    )
    .run(customerId, NOW)
}

async function seedRecipients(count: number) {
  const s = await setup()
  for (let i = 0; i < count; i++) {
    grantMarketing(s, insertCustomer(s.conn, { channelIds: [s.channelId] }).id)
  }
  const created = await createCampaign(s.platform, {
    name: "Bulk",
    subject: "Hi",
    body: "Body",
    now: NOW,
  })
  return { s, created }
}

function outboxPayloads(s: Awaited<ReturnType<typeof setup>>) {
  return (
    s.conn.prepare("SELECT payload FROM outbox WHERE event = ?").all(EMAIL_CAMPAIGN_SEND_EVENT) as {
      payload: string
    }[]
  ).map((r) => JSON.parse(r.payload) as { campaign: string; recipient: string })
}

describe("email campaign queue chunking", () => {
  it("queues more than 200 recipients across chunks, each exactly once", async () => {
    const { s, created } = await seedRecipients(220)
    const result = await queueCampaign(s.platform, created.publicId, NOW + 2)
    expect(result.queued).toBe(220)
    expect(result.campaign).toMatchObject({ status: "queued", recipientCount: 220 })
    const rows = outboxPayloads(s)
    expect(rows).toHaveLength(220)
    expect(new Set(rows.map((r) => r.recipient)).size).toBe(220)
  })

  it("retries safely when a chunk fails midway", async () => {
    const { s, created } = await seedRecipients(220)
    let calls = 0
    const flaky = {
      db: s.platform.db,
      atomic: async (stmts: Parameters<typeof s.platform.atomic>[0]) => {
        calls += 1
        if (calls === 2) throw new Error("boom")
        return s.platform.atomic(stmts)
      },
    }
    await expect(queueCampaign(flaky, created.publicId, NOW + 2)).rejects.toThrow("boom")
    expect(outboxPayloads(s)).toHaveLength(200)
    const retried = await queueCampaign(s.platform, created.publicId, NOW + 3)
    expect(retried.queued).toBe(220)
    expect(retried.campaign).toMatchObject({ status: "queued", recipientCount: 220 })
    const rows = outboxPayloads(s)
    expect(rows).toHaveLength(220)
    expect(new Set(rows.map((r) => r.recipient)).size).toBe(220)
  })
})
