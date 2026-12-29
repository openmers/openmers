import { describe, expect, it } from "vitest"
import { NOW, setup } from "../customers/merge/__testing__/seed"
import {
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  EmailCampaignError,
  getCampaign,
  listCampaigns,
  updateCampaign,
  validateCampaignFields,
} from "./index"

it("cleans the text of a campaign and refuses a link that would run", () => {
  const html = '<a href="javascript:x()">a</a><script>1</script><p>ok</p>'
  const { blocks } = validateCampaignFields({ blocks: [{ type: "text", html }] })
  expect(JSON.stringify(blocks)).toContain("<p>ok</p>")
  expect(JSON.stringify(blocks)).not.toMatch(/javascript:|<script/)
  expect(() =>
    validateCampaignFields({ blocks: [{ type: "button", label: "x", url: "javascript:x()" }] }),
  ).toThrow(expect.objectContaining({ code: "INVALID_INPUT" }))
})

describe("email campaigns", () => {
  it("creates, validates, updates, lists, gets and deletes a draft", async () => {
    const s = await setup()
    await expect(
      createCampaign(s.platform, {
        channelId: s.channelId,
        name: "Sale",
        subject: "  ",
        blocks: [{ type: "text", html: "Hi" }],
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    const created = await createCampaign(s.platform, {
      channelId: s.channelId,
      name: "  Sale  ",
      subject: "Big sale",
      blocks: [{ type: "text", html: "Hello there" }],
      now: NOW,
    })
    expect(created).toMatchObject({
      name: "Sale",
      subject: "Big sale",
      status: "draft",
      recipientCount: 0,
    })
    expect(created.publicId.startsWith("cmp_")).toBe(true)

    const updated = await updateCampaign(
      s.platform,
      { channelId: s.channelId, publicId: created.publicId },
      {
        subject: "Bigger sale",
        now: NOW + 1,
      },
    )
    expect(updated.subject).toBe("Bigger sale")
    expect(updated.updatedAt).toBe(NOW + 1)
    expect(await listCampaigns(s.platform, { channelId: s.channelId })).toHaveLength(1)
    expect(
      (await getCampaign(s.platform, { channelId: s.channelId, publicId: created.publicId }))
        .blocks,
    ).toEqual([{ type: "text", html: "Hello there" }])

    const elsewhere = { channelId: s.otherChannelId, publicId: created.publicId }
    await expect(getCampaign(s.platform, elsewhere)).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(deleteCampaign(s.platform, elsewhere)).rejects.toMatchObject({ code: "NOT_FOUND" })

    await deleteCampaign(s.platform, { channelId: s.channelId, publicId: created.publicId })
    expect(await listCampaigns(s.platform, { channelId: s.channelId })).toHaveLength(0)
    await expect(
      getCampaign(s.platform, { channelId: s.channelId, publicId: created.publicId }),
    ).rejects.toBeInstanceOf(EmailCampaignError)
  })

  it("duplicates a campaign into a draft with a copy name and reset recipients", async () => {
    const s = await setup()
    const longName = "x".repeat(200)
    const created = await createCampaign(s.platform, {
      channelId: s.channelId,
      name: longName,
      subject: "Big sale",
      blocks: [{ type: "text", html: "Hello there" }],
      now: NOW,
    })
    const copy = await duplicateCampaign(
      s.platform,
      { channelId: s.channelId, publicId: created.publicId },
      NOW + 5,
    )
    expect(copy).toMatchObject({
      name: `${"x".repeat(193)} (copy)`,
      subject: "Big sale",
      blocks: [{ type: "text", html: "Hello there" }],
      status: "draft",
      recipientCount: 0,
      createdAt: NOW + 5,
      updatedAt: NOW + 5,
    })
    expect(copy.publicId).not.toBe(created.publicId)
    expect(copy.name.length).toBe(200)
    await expect(
      duplicateCampaign(s.platform, { channelId: s.channelId, publicId: "cmp_missing" }, NOW),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })
})
