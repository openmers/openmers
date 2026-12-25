import { priceLists } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import type { Platform } from "../../../platform"
import { auditStatement } from "../../audit"
import { followStatements } from "../priceLists/followList"
import { dailyRates, fetchDailyRates, rateBetween } from "../rates/dailyRates"

type RatesPlatform = Pick<Platform, "db" | "atomic" | "purge">

/** Moves the lists that take the day's rate to the newest one; the number of lists changed. */
async function applyDailyRates(p: RatesPlatform, now: number): Promise<number> {
  const source = alias(priceLists, "source")
  const lists = await p.db
    .select({
      list: { id: priceLists.id, publicId: priceLists.publicId, currency: priceLists.currency },
      channelId: priceLists.channelId,
      rule: priceLists.followRule,
      source: { id: source.id, publicId: source.publicId, currency: source.currency },
    })
    .from(priceLists)
    .innerJoin(source, eq(source.id, priceLists.fxSourcePriceListId))
    .where(sql`json_extract(${priceLists.followRule}, '$.autoRate') = 1`)
  if (lists.length === 0) return 0
  const rates = await dailyRates(p)
  let changed = 0
  for (const { list, channelId, rule, source: from } of lists) {
    const rate = rateBetween(rates, from.currency, list.currency)
    if (!rule || rate === null || rate === rule.rate) continue
    const next = { ...rule, rate }
    // An edit made in the meantime wins: every statement checks the rule it was made for.
    const ruleIs = (value: object) =>
      sql`(SELECT "follow_rule" FROM "price_lists" WHERE "id" = ${list.id}) = ${JSON.stringify(value)}`
    await p.atomic([
      p.db
        .update(priceLists)
        .set({ followRule: next, updatedAt: now })
        .where(and(eq(priceLists.id, list.id), ruleIs(rule)))
        .toSQL(),
      ...followStatements(from, list, next, now, { guard: ruleIs(next) }),
      auditStatement(
        p.db,
        {
          actor: { type: "system" },
          action: "prices:write",
          entityType: "price_list",
          entityPublicId: list.publicId,
          channelId,
          after: { publicId: list.publicId, rate, day: rates?.day },
        },
        now,
        ruleIs(next),
      ),
    ])
    await p.purge([`pl:${list.publicId}`])
    changed++
  }
  return changed
}

/** Daily exchange rates: asks the bank when new ones are due, then brings the price lists along. */
export async function updateRates(
  p: RatesPlatform,
  now: number,
  load: () => Promise<string>,
): Promise<number> {
  let problem: unknown
  await fetchDailyRates(p, now, load).catch((error: unknown) => {
    problem = error
  })
  // Also without new rates: a list may still wait for the last ones.
  const changed = await applyDailyRates(p, now)
  if (problem) throw problem
  return changed
}
