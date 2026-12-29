import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { ANONYMOUS_ACTOR } from "../../ctx"
import { createCampaign, getCampaign, queueCampaign } from "../emailCampaigns"
import { campaignSetup } from "../emailCampaigns/__testing__/campaignSetup"
import { NOW, run } from "../notify/__testing__/notifyHarness"
import {
  createMessageTemplate,
  deleteMessageTemplate,
  duplicateMessageTemplate,
  listMessageTemplates,
  updateMessageTemplate,
} from "./index"

describeOnTargets("messages kept as templates", (getDb) => {
  it("keeps, copies, changes and deletes them per shop", async () => {
    const { platform, ref } = await campaignSetup(getDb, 1)
    const ctx = { platform, channelId: ref.channelId, now: NOW, actor: ANONYMOUS_ACTOR }
    const blocks = [{ type: "text" as const, html: "<p>Hi</p><script>1</script>" }]
    const input = { name: " News ", channel: "email" as const, subject: "S", previewText: "" }
    const made = await createMessageTemplate(ctx, { ...input, blocks })
    expect(made).toMatchObject({ name: "News", blocks: [{ type: "text", html: "<p>Hi</p>" }] })
    await duplicateMessageTemplate({ ...ctx, now: NOW + 1 }, made.id, "en")
    await updateMessageTemplate({ ...ctx, now: NOW + 2 }, made.id, { subject: "New" })
    const shown = async () =>
      (await listMessageTemplates(platform, ref.channelId)).map(
        (one) => `${one.name}: ${one.subject}`,
      )
    expect(await shown()).toEqual(["News: New", "News (copy): S"])
    const elsewhere = { ...ctx, channelId: 999 }
    await expect(deleteMessageTemplate(elsewhere, made.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
    await deleteMessageTemplate(ctx, made.id)
    expect(await shown()).toEqual(["News (copy): S"])
  })

  it("sends the parts of a campaign with the customer's name, and not an unfinished one", async () => {
    const t = await campaignSetup(getDb, 1)
    run(t.db, "UPDATE customers SET first_name = 'Mia' WHERE public_id = 'cus_mail1'")
    const write = async (blocks: Parameters<typeof createCampaign>[1]["blocks"]) => {
      const fields = { name: "N", subject: "For {{first_name}}", blocks, now: NOW }
      const { publicId } = await createCampaign(t.platform, { ...t.ref, ...fields })
      return { ...t.ref, publicId }
    }
    const open = await write([{ type: "discount", title: "x", text: "", code: "" }])
    await expect(queueCampaign(t.platform, open, NOW, t.delivery)).rejects.toThrow(
      "choose the discount code",
    )
    const done = await write([{ type: "button", label: "See", url: "/c/new" }])
    await queueCampaign(t.platform, done, NOW, t.delivery)
    await t.tick(NOW)
    expect(t.sent.map(({ subject }) => subject)).toEqual(["For Mia"])
    expect(t.sent[0]?.html).toContain("https://shop.example/c/new?utm_source=email")
  })

  it("reads a campaign from before the parts as one text", async () => {
    const t = await campaignSetup(getDb, 1)
    run(t.db, "UPDATE email_campaigns SET blocks = NULL, body = '<p>Old</p>'")
    expect((await getCampaign(t.platform, t.ref)).blocks).toEqual([
      { type: "text", html: "<p>Old</p>" },
    ])
  })
})
