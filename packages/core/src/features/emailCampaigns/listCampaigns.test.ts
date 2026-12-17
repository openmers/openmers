import { describe, expect, it } from "vitest"
import { NOW, setup } from "../customers/merge/__testing__/seed"
import { createCampaign, listCampaigns } from "./index"

describe("listCampaigns search", () => {
  it("matches by name, by subject, no match, and escapes %", async () => {
    const s = await setup()
    await createCampaign(s.platform, {
      name: "Spring Sale",
      subject: "Hello world",
      body: "Body",
      now: NOW,
    })
    await createCampaign(s.platform, {
      name: "Winter News",
      subject: "Spring launch",
      body: "Body",
      now: NOW + 1,
    })
    await createCampaign(s.platform, {
      name: "50% off",
      subject: "Discount",
      body: "Body",
      now: NOW + 2,
    })
    await createCampaign(s.platform, {
      name: "500 off",
      subject: "Discount",
      body: "Body",
      now: NOW + 3,
    })

    const byName = await listCampaigns(s.platform, { q: " winter " })
    expect(byName.map((c) => c.name)).toEqual(["Winter News"])
    const bySubject = await listCampaigns(s.platform, { q: "SPRING" })
    expect(bySubject.map((c) => c.name).sort()).toEqual(["Spring Sale", "Winter News"])
    expect(await listCampaigns(s.platform, { q: "nothing-matches" })).toEqual([])
    const literalPercent = await listCampaigns(s.platform, { q: "0%" })
    expect(literalPercent.map((c) => c.name)).toEqual(["50% off"])
  })
})
