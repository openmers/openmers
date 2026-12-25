import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { recordVisit, type VisitInput } from "../reports"
import { DAY, NOW, placeOrder, seed } from "../reports/__testing__/fixtures"
import {
  createMarketingCampaign,
  deleteMarketingCampaign,
  reportMarketing,
  resolveMarketingLink,
  updateMarketingCampaign,
} from "."

describeOnTargets("marketing campaigns", (getDb) => {
  function setup() {
    const db = getDb()
    const s = seed(db)
    const platform = sqlitePlatform(db)
    const ctx = {
      platform,
      channel: { id: s.channel },
      actor: { type: "admin", id: 1, permissions: new Set() },
      now: NOW,
      requestId: "req",
      lang: "en",
    } as unknown as Parameters<typeof createMarketingCampaign>[0]
    const visit = (client: string, over: Partial<VisitInput>, now = NOW) =>
      recordVisit(
        platform,
        {
          channel: { id: s.channel, timezone: "Europe/Istanbul" },
          client,
          agent: "Mozilla/5.0",
          path: "/",
          step: "page",
          source: "",
          country: null,
          ...over,
        },
        now,
      )
    return { db, s, platform, ctx, visit }
  }

  it("gives each link a code of its own that leads to its page with the campaign on it", async () => {
    const { platform, s, ctx } = setup()
    const made = await createMarketingCampaign(ctx, {
      name: "Spring Sale",
      also: [" Spring-Ads ", "spring-ads"],
      links: [
        { path: "/products/mug?color=red", source: "Instagram" },
        { path: "", source: "flyer", code: "stolen" },
      ],
    })
    expect(made).toMatchObject({ code: "spring-sale", also: ["spring-ads"] })
    const [first, second] = made.links
    if (!first || !second) throw new Error("no links")
    expect(second).toMatchObject({ path: "/", source: "flyer" })
    expect(second.code).toMatch(/^[0-9a-z]{7}$/)
    const to = (code: string) => resolveMarketingLink(platform.db, s.channel, code)
    expect(await to(first.code)).toBe(
      "/products/mug?color=red&utm_source=instagram&utm_campaign=spring-sale",
    )
    expect(await to("nothing")).toBeNull()

    const again = { name: "Spring Sale", also: [], links: [] }
    expect((await createMarketingCampaign(ctx, again)).code).toMatch(/^spring-sale-/)
    await expect(
      createMarketingCampaign(ctx, { ...again, code: "Spring-Sale" }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    for (const path of ["https://evil.test/", "//evil.test", "/\\evil.test", "mug"]) {
      await expect(
        updateMarketingCampaign(ctx, { publicId: made.publicId, links: [{ path, source: "x" }] }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    }

    const kept = await updateMarketingCampaign(ctx, {
      publicId: made.publicId,
      links: [{ ...first, path: "/collections/new" }],
    })
    expect(kept.links).toEqual([{ ...first, path: "/collections/new" }])
    expect(await to(second.code)).toBeNull()
    await deleteMarketingCampaign(ctx, made.publicId)
    expect(await to(first.code)).toBeNull()
  })

  it("counts visitors and sales by campaign and source", async () => {
    const { db, s, platform, ctx, visit } = setup()
    await createMarketingCampaign(ctx, { name: "Spring", also: ["spring-ads"], links: [] })
    const { orderPublicId: order } = await placeOrder(s, "USD", 1, 1000, 1200)
    const { orderPublicId: late } = await placeOrder(s, "EUR", 1, 900, 1000)
    const number = (publicId: unknown) =>
      String(db.prepare("SELECT number FROM orders WHERE public_id = ?").pluck().get(publicId))

    await visit("a", { source: "instagram", campaign: "spring" })
    await visit("a", { step: "cart" })
    await visit("a", { step: "order", order: number(order) })
    // opened again from another ad: the order keeps what it came from
    await visit("a", { source: "search", step: "order", order: number(order) })
    await visit("b", { source: "network", campaign: "spring-ads" })
    await visit("c", { source: "network", campaign: "other" })
    // an order of long ago is not claimed by today's visit
    await visit("d", { step: "order", order: number(late) }, NOW + 2 * 3_600_000)

    const report = await reportMarketing(platform, s.channel, { from: DAY, to: DAY })
    expect(report.campaigns).toMatchObject([
      {
        name: "Spring",
        figures: {
          visitors: 1,
          orders: 1,
          sales: [{ currency: "USD", amount: expect.any(Number) }],
        },
        sources: [
          { source: "instagram", visitors: 0, orders: 1 },
          { source: "network", visitors: 1, orders: 0 },
        ],
      },
    ])
    expect(report.unassigned).toMatchObject([{ code: "other", visitors: 1 }])
    expect(report.sources.find(({ source }) => source === null)).toMatchObject({ orders: 1 })
  })
})
