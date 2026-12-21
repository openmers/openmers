import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, setup } from "../customers/merge/__testing__/seed"
import { createCampaign, previewCampaignRecipients, queueCampaign } from "./index"

function grantMarketing(s: Awaited<ReturnType<typeof setup>>, customerId: number) {
  s.conn
    .prepare(
      `INSERT INTO customer_consent_state (customer_id, channel, purpose, status, updated_at)
       VALUES (?, 'email', 'marketing', 'granted', ?)`,
    )
    .run(customerId, NOW)
}

describe("email campaign recipients", () => {
  it("excludes customers with a deletion request or a blank e-mail", async () => {
    const s = await setup()
    const valid = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const blank = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const deleted = insertCustomer(s.conn, { channelIds: [s.channelId] })
    for (const c of [valid, blank, deleted]) grantMarketing(s, c.id)
    s.conn.prepare("UPDATE customers SET email = '   ' WHERE id = ?").run(blank.id)
    s.conn
      .prepare("UPDATE customers SET deletion_requested_at = ? WHERE id = ?")
      .run(NOW, deleted.id)

    const created = await createCampaign(s.platform, {
      name: "Sale",
      subject: "Big sale",
      body: "Hello there",
      now: NOW,
    })
    const preview = await previewCampaignRecipients(s.platform, created.publicId)
    expect(preview.count).toBe(1)
    expect(preview.sample).toEqual([`${valid.publicId}@example.com`])
    const queued = await queueCampaign(s.platform, created.publicId, NOW + 2)
    expect(queued.queued).toBe(1)
  })
})
