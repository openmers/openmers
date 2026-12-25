import { currencyRates } from "@openmers/db"
import { and, desc, eq, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { BULLETIN_SOURCE, bulletinDue, parseBulletin } from "./bulletin"

const LIRA = "TRY"

export type DailyRates = {
  /** `YYYY-MM-DD` the rates are of. */
  day: string
  /** Lira for one unit of each currency; the lira itself is 1. */
  lira: Record<string, number>
}

async function latestDay(p: Pick<Platform, "db">): Promise<string | null> {
  const [row] = await p.db
    .select({ day: currencyRates.day })
    .from(currencyRates)
    .where(
      and(
        eq(currencyRates.base, "USD"),
        eq(currencyRates.quote, LIRA),
        eq(currencyRates.source, BULLETIN_SOURCE),
      ),
    )
    .orderBy(desc(currencyRates.day))
    .limit(1)
  return row?.day ?? null
}

/** The newest rates of the central bank; `null` before the first ones came in. */
export async function dailyRates(p: Pick<Platform, "db">): Promise<DailyRates | null> {
  const day = await latestDay(p)
  if (!day) return null
  const rows = await p.db
    .select({ currency: currencyRates.base, rateE9: currencyRates.rateE9 })
    .from(currencyRates)
    .where(
      and(
        eq(currencyRates.day, day),
        eq(currencyRates.quote, LIRA),
        eq(currencyRates.source, BULLETIN_SOURCE),
      ),
    )
  return {
    day,
    lira: { [LIRA]: 1, ...Object.fromEntries(rows.map((r) => [r.currency, r.rateE9 / 1e9])) },
  }
}

/** One unit of `from` in `to`; `null` when the bank has no rate for one of them. */
export function rateBetween(rates: DailyRates | null, from: string, to: string): number | null {
  const [a, b] = [rates?.lira[from], rates?.lira[to]]
  return a && b ? Number((a / b).toPrecision(8)) : null
}

/** Stores the newest bulletin when it is time for one; the number of rates written. */
export async function fetchDailyRates(
  p: Pick<Platform, "db" | "atomic">,
  now: number,
  load: () => Promise<string>,
): Promise<number> {
  const latest = await latestDay(p)
  if (!bulletinDue(now, latest)) return 0
  const { day, rates } = parseBulletin(await load())
  if (latest !== null && day <= latest) return 0
  const rows = JSON.stringify(rates.map(({ currency, rateE9 }) => [currency, rateE9]))
  await p.atomic([
    sqlStatement(sql`INSERT INTO "currency_rates"
        ("day", "base", "quote", "rate_e9", "source", "created_at", "updated_at")
      SELECT ${day}, json_extract(value, '$[0]'), ${LIRA}, json_extract(value, '$[1]'),
        ${BULLETIN_SOURCE}, ${now}, ${now}
      FROM json_each(${rows}) WHERE true
      ON CONFLICT ("day", "base", "quote") DO UPDATE SET "rate_e9" = excluded."rate_e9",
        "source" = excluded."source", "updated_at" = excluded."updated_at"`),
  ])
  return rates.length
}
