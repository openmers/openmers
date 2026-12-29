import { describe, expect, it } from "vitest"
import { NOW, setup } from "../customers/merge/__testing__/seed"
import { createCampaign, listCampaigns } from "./index"

describe("listCampaigns search", () => {
  it("matches by name, by subject, no match, and escapes %", async () => {
    const s = await setup()
    await createCampaign(s.platform, {
      channelId: s.channelId,
      name: "Spring Sale",
      subject: "Hello world",
      blocks: [{ type: "text", html: "Body" }],
      now: NOW,
    })
    await createCampaign(s.platform, {
      channelId: s.channelId,
      name: "Winter News",
      subject: "Spring launch",
      blocks: [{ type: "text", html: "Body" }],
      now: NOW + 1,
    })
    await createCampaign(s.platform, {
      channelId: s.channelId,
      name: "50% off",
      subject: "Discount",
      blocks: [{ type: "text", html: "Body" }],
      now: NOW + 2,
    })
    await createCampaign(s.platform, {
      channelId: s.channelId,
      name: "500 off",
      subject: "Discount",
      blocks: [{ type: "text", html: "Body" }],
      now: NOW + 3,
    })

    const byName = await listCampaigns(s.platform, { channelId: s.channelId, q: " winter " })
    expect(byName.map((c) => c.name)).toEqual(["Winter News"])
    const bySubject = await listCampaigns(s.platform, { channelId: s.channelId, q: "SPRING" })
    expect(bySubject.map((c) => c.name).sort()).toEqual(["Spring Sale", "Winter News"])
    expect(await listCampaigns(s.platform, { channelId: s.otherChannelId })).toEqual([])
    expect(
      await listCampaigns(s.platform, { channelId: s.channelId, q: "nothing-matches" }),
    ).toEqual([])
    const literalPercent = await listCampaigns(s.platform, { channelId: s.channelId, q: "0%" })
    expect(literalPercent.map((c) => c.name)).toEqual(["50% off"])
  })
})
