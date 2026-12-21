import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "./__testing__/seed"
import { buildUsageStatements } from "./buildUsageStatements"

describeOnTargets("promotion usage guard: enabled and date window", (getDb) => {
  const used = (id: number) =>
    getDb().prepare("SELECT used FROM promotions WHERE id = ?").pluck().get(id)

  it("a promotion disabled or out of its window after pricing is not consumed", async () => {
    const p = sqlitePlatform(getDb())
    const s = seed(getDb())
    const reserve = (promo: number) =>
      p.atomic(
        buildUsageStatements({
          results: [{ promotionId: promo, effective: true }],
          reservationId: s.reservation(),
          customerId: null,
          now: NOW,
        }).statements,
      )
    const set = (promo: number, col: string, value: number) =>
      s.run(`UPDATE promotions SET ${col} = ? WHERE id = ?`, value, promo)
    const disabled = s.promotion(null)
    set(disabled, "enabled", 0)
    const expired = s.promotion(null)
    set(expired, "ends_at", NOW)
    const future = s.promotion(null)
    set(future, "starts_at", NOW + 1)
    const live = s.promotion(null)
    set(live, "starts_at", NOW)
    set(live, "ends_at", NOW + 1)
    expect(await reserve(disabled)).toEqual([0, 0])
    expect(await reserve(expired)).toEqual([0, 0])
    expect(await reserve(future)).toEqual([0, 0])
    expect(await reserve(live)).toEqual([1, 1])
    expect([disabled, expired, future, live].map(used)).toEqual([0, 0, 0, 1])
  })
})
