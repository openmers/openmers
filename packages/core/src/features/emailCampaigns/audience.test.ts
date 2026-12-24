import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { groupReferenceBlocker } from "../customers/groups/shared/groupReferenceBlocker"
import { NOW, one, run } from "../notify/__testing__/notifyHarness"
import { campaignSetup } from "./__testing__/campaignSetup"
import {
  getCampaign,
  previewAudience,
  previewCampaignRecipients,
  queueCampaign,
  stopCampaign,
  updateCampaign,
} from "./index"

const HOUR = 3_600_000
type T = Awaited<ReturnType<typeof campaignSetup>>

function addGroup(t: T, id: string, rule: unknown = null) {
  run(
    t.db,
    `INSERT INTO customer_groups (public_id, name, kind, rule, affects_commerce, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, 1, 1)`,
    id,
    id,
    rule ? "smart" : "manual",
    rule ? JSON.stringify(rule) : null,
  )
}

describeOnTargets("whom a campaign goes to", (getDb) => {
  it("reaches only the members of its group who agreed", async () => {
    const t = await campaignSetup(getDb, 4)
    addGroup(t, "grp_vip")
    run(
      t.db,
      `INSERT INTO customer_group_members (group_id, customer_id, source, added_at)
       SELECT g.id, c.id, 'manual', 1 FROM customer_groups g, customers c
       WHERE g.public_id = 'grp_vip' AND c.public_id IN ('cus_mail1', 'cus_mail2')`,
    )
    run(
      t.db,
      `UPDATE customer_consent_state SET status = 'withdrawn'
       WHERE customer_id = (SELECT id FROM customers WHERE public_id = 'cus_mail2')`,
    )
    const { channelId } = t.ref
    const audience = (group: string | null) =>
      previewAudience(t.platform, { channelId, group, now: NOW })
    expect(await audience("grp_vip")).toEqual({ count: 1, sample: ["m1@x.test"] })
    expect(await audience(null)).toMatchObject({ count: 3 })
    await expect(audience("grp_none")).rejects.toMatchObject({ code: "NOT_FOUND" })

    const saved = await updateCampaign(t.platform, t.ref, { group: "grp_vip", now: NOW })
    expect(saved.group).toEqual({ id: "grp_vip", name: "grp_vip" })
    const groupId = one(t.db, "SELECT id FROM customer_groups") as number
    expect(await groupReferenceBlocker(t.platform, groupId)).toContain("e-mail campaign")
    await queueCampaign(t.platform, t.ref, NOW, t.delivery)
    await t.tick(NOW)
    expect(t.sent.map((mail) => mail.to)).toEqual(["m1@x.test"])
    expect(await groupReferenceBlocker(t.platform, groupId)).toBeNull()
  })

  it("follows the rule of a smart group", async () => {
    const t = await campaignSetup(getDb, 3)
    addGroup(t, "grp_new", { all: [{ field: "tag", op: "in", value: ["vip"] }] })
    run(
      t.db,
      `INSERT INTO customer_tags (customer_id, tag)
       SELECT id, 'vip' FROM customers WHERE public_id = 'cus_mail3'`,
    )
    await updateCampaign(t.platform, t.ref, { group: "grp_new", now: NOW })
    expect(await previewCampaignRecipients(t.platform, t.ref, NOW)).toEqual({
      count: 1,
      sample: ["m3@x.test"],
    })
  })

  it("reaches nobody, not everybody, once its group is gone", async () => {
    const t = await campaignSetup(getDb, 2)
    addGroup(t, "grp_gone")
    await updateCampaign(t.platform, t.ref, { group: "grp_gone", now: NOW })
    run(t.db, "DELETE FROM customer_groups")
    expect((await getCampaign(t.platform, t.ref)).group?.name).toBeNull()
    expect(await previewCampaignRecipients(t.platform, t.ref, NOW)).toMatchObject({ count: 0 })
    await expect(queueCampaign(t.platform, t.ref, NOW, t.delivery)).rejects.toMatchObject({
      code: "INVALID_STATE",
    })
  })
})

describeOnTargets("a campaign for later", (getDb) => {
  it("waits for its time, and a schedule taken back never starts it", async () => {
    const t = await campaignSetup(getDb, 2)
    const queue = (at: number) => queueCampaign(t.platform, t.ref, NOW, t.delivery, undefined, at)
    await expect(queue(NOW - 1)).rejects.toMatchObject({ code: "INVALID_INPUT" })

    const { campaign } = await queue(NOW + HOUR)
    expect(campaign).toMatchObject({ status: "scheduled", scheduledAt: NOW + HOUR })
    await t.tick(NOW)
    expect(t.sent).toHaveLength(0)

    expect(await stopCampaign(t.platform, t.ref, NOW)).toMatchObject({
      status: "draft",
      scheduledAt: null,
      recipientCount: 0,
    })
    await queue(NOW + 3 * HOUR)
    await t.tick(NOW + HOUR)
    expect(t.sent).toHaveLength(0)

    await t.tick(NOW + 3 * HOUR)
    expect(t.sent).toHaveLength(2)
    expect(await getCampaign(t.platform, t.ref)).toMatchObject({ status: "sent", sentCount: 2 })
  })
})
