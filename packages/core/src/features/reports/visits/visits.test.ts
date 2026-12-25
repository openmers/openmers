import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { DAY, NOW, placeOrder, seed } from "../__testing__/fixtures"
import { reportProfit } from "../admin/profit"
import { purgeVisits, recordVisit, type VisitInput } from "./recordVisit"
import { liveVisits, reportSearches, reportVisits } from "./visitReports"

describeOnTargets("visits and profit", (getDb) => {
  it("counts a visitor once a day with the furthest step, without keeping who it was", async () => {
    const db = getDb()
    const s = seed(db)
    const p = sqlitePlatform(db)
    const visit = (over: Partial<VisitInput>, at = NOW) =>
      recordVisit(
        p,
        {
          channel: { id: s.channel, timezone: "Europe/Istanbul" },
          client: "203.0.113.7",
          agent: "Mozilla/5.0 (iPhone)",
          path: "/",
          step: "page",
          source: "search.test",
          country: "TR",
          ...over,
        },
        at,
      )
    await visit({})
    await visit({ step: "checkout", path: "/checkout", source: "" })
    await visit({ step: "product", path: "/products/mug", source: "", campaign: "spring" })
    // the last way in counts, and opening another page is not one
    await visit({ campaign: "later" })
    await visit({ source: "" })
    await visit({ client: "203.0.113.8", agent: "Mozilla/5.0 (X11)", source: "", country: null })
    expect(await visit({ agent: "Googlebot/2.1" })).toBe(false)
    expect(await visit({ client: "unknown" })).toBe(false)

    const report = await reportVisits(p, s.channel, { from: DAY, to: DAY })
    expect(report).toMatchObject({
      current: { visitors: 2, pageViews: 6, product: 1, cart: 1, checkout: 1, ordered: 0 },
      previous: { visitors: 0 },
      days: [{ day: DAY, visitors: 2, ordered: 0 }],
    })
    expect(report.sources).toContainEqual({ source: "search.test", visitors: 1, ordered: 0 })
    expect(report.campaigns).toEqual([{ campaign: "later", visitors: 1, ordered: 0 }])
    expect(await liveVisits(p, s.channel, NOW + 1000)).toMatchObject({
      visitors: 2,
      checkout: 1,
      countries: [{ country: "TR", visitors: 1 }],
    })
    expect((await liveVisits(p, s.channel, NOW + 600_000)).visitors).toBe(0)
    expect(JSON.stringify(db.prepare("SELECT * FROM visits").all())).not.toContain("203.0.113")

    const DAY_MS = 86_400_000
    await purgeVisits(p, NOW + 3 * DAY_MS)
    expect(db.prepare("SELECT count(*) FROM visit_salts").pluck().get()).toBe(0)
    expect(db.prepare("SELECT count(*) FROM visits").pluck().get()).toBe(2)
    await purgeVisits(p, NOW + 401 * DAY_MS)
    expect(db.prepare("SELECT count(*) FROM visits").pluck().get()).toBe(0)
  })

  it("counts what was searched, without contacts typed by mistake", async () => {
    const db = getDb()
    const s = seed(db)
    const p = sqlitePlatform(db)
    const typed = (term: string, found: boolean) =>
      recordVisit(
        p,
        {
          channel: { id: s.channel, timezone: "Europe/Istanbul" },
          client: "203.0.113.7",
          agent: "Mozilla/5.0",
          path: "/search",
          step: "page",
          source: "",
          country: null,
          search: { term, found },
        },
        NOW,
      )
    await typed("Red  Mug", true)
    await typed("red mug ", true)
    await typed("teapot", false)
    await typed("ada@example.com", false)
    await typed("+90 555 111 22 33", false)
    expect(await reportSearches(p, s.channel, { from: DAY, to: DAY })).toEqual({
      from: DAY,
      to: DAY,
      top: [
        { term: "red mug", searches: 2, misses: 0 },
        { term: "teapot", searches: 1, misses: 1 },
      ],
      missed: [{ term: "teapot", searches: 1, misses: 1 }],
    })
    await purgeVisits(p, NOW + 402 * 86_400_000)
    expect(db.prepare("SELECT count(*) FROM search_terms").pluck().get()).toBe(0)
  })

  it("takes the cost at the time of sale and tells what has none", async () => {
    const db = getDb()
    const s = seed(db)
    db.prepare("UPDATE product_variants SET cost = 700, cost_currency = 'USD'").run()
    await placeOrder(s, "USD", 3, 1000, 1200)
    await placeOrder(s, "EUR", 1, 900, 1000)
    db.prepare("UPDATE product_variants SET cost = 1").run()
    const range = { from: DAY, to: DAY }
    const report = await reportProfit(sqlitePlatform(db), s.channel, range)
    expect(report.currencies).toMatchObject([
      { currency: "EUR", sales: 900, cost: 0, profit: 0, unknownQuantity: 1 },
      {
        currency: "USD",
        sales: 3000,
        cost: 2100,
        profit: 900,
        unknownQuantity: 0,
        items: [{ sku: "SKU-1", quantity: 3, profit: 900 }],
      },
    ])
  })
})
