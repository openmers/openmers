import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { listDays, validateRange } from "../admin/range"

type Reader = Pick<Platform, "batch">

export type VisitTotals = {
  visitors: number
  pageViews: number
  /** Visitors who opened a product, had a full cart, reached the checkout and ordered. */
  product: number
  cart: number
  checkout: number
  ordered: number
}

export type VisitReport = {
  from: string
  to: string
  current: VisitTotals
  previous: VisitTotals
  days: { day: string; visitors: number; ordered: number }[]
  /** Where visitors came from; an empty source is a direct visit. */
  sources: { source: string; visitors: number; ordered: number }[]
  /** Named campaign links that brought someone. */
  campaigns: { campaign: string; visitors: number; ordered: number }[]
  devices: { device: string; visitors: number; ordered: number }[]
}

const FUNNEL = sql`count(*) AS visitors, coalesce(sum("page_views"), 0) AS views,
  coalesce(sum("step" >= 1), 0) AS product, coalesce(sum("step" >= 2), 0) AS cart,
  coalesce(sum("step" >= 3), 0) AS checkout, coalesce(sum("step" >= 4), 0) AS ordered`

const totals = (row: Record<string, unknown> | undefined): VisitTotals => ({
  visitors: Number(row?.visitors ?? 0),
  pageViews: Number(row?.views ?? 0),
  product: Number(row?.product ?? 0),
  cart: Number(row?.cart ?? 0),
  checkout: Number(row?.checkout ?? 0),
  ordered: Number(row?.ordered ?? 0),
})

/** Visitors per day, how far they got and where they came from. */
export async function reportVisits(
  p: Reader,
  channelId: number,
  input: { from: string; to: string },
): Promise<VisitReport> {
  const range = validateRange(input)
  const within = (from: string, to: string) =>
    sql`FROM "visits" WHERE "channel_id" = ${channelId} AND "day" BETWEEN ${from} AND ${to}`
  const now = within(range.from, range.to)
  const by = (column: string, when = sql``) => {
    const name = sql.identifier(column)
    return sqlStatement(sql`SELECT ${name} AS key, ${FUNNEL} ${now} ${when}
      GROUP BY ${name} ORDER BY visitors DESC LIMIT 10`)
  }
  const [current = [], previous = [], days = [], sources = [], devices = [], campaigns = []] =
    await p.batch([
      sqlStatement(sql`SELECT ${FUNNEL} ${now}`),
      sqlStatement(sql`SELECT ${FUNNEL} ${within(range.previousFrom, range.previousTo)}`),
      sqlStatement(sql`SELECT "day", ${FUNNEL} ${now} GROUP BY "day"`),
      by("source"),
      by("device"),
      by("campaign", sql`AND "campaign" <> ''`),
    ])
  const ofDay = new Map(days.map((row) => [String(row.day), totals(row)]))
  const short = (row: Record<string, unknown>) => {
    const { visitors, ordered } = totals(row)
    return { visitors, ordered }
  }
  return {
    from: range.from,
    to: range.to,
    current: totals(current[0]),
    previous: totals(previous[0]),
    days: listDays(range.from, range.days).map((day) => ({
      day,
      visitors: ofDay.get(day)?.visitors ?? 0,
      ordered: ofDay.get(day)?.ordered ?? 0,
    })),
    sources: sources.map((row) => ({ source: String(row.key), ...short(row) })),
    campaigns: campaigns.map((row) => ({ campaign: String(row.key), ...short(row) })),
    devices: devices.map((row) => ({ device: String(row.key), ...short(row) })),
  }
}

/** A visitor counts as here for this long after opening a page. */
const HERE_MS = 5 * 60_000

export type LiveVisits = {
  visitors: number
  /** Of them, with a full cart, in the checkout, and done ordering. */
  cart: number
  checkout: number
  ordered: number
  pages: { path: string; visitors: number }[]
  countries: { country: string; visitors: number }[]
}

/** Who is in the shop right now. */
export async function liveVisits(p: Reader, channelId: number, now: number): Promise<LiveVisits> {
  const here = sql`FROM "visits" WHERE "channel_id" = ${channelId}
    AND "last_seen_at" > ${now - HERE_MS}`
  const [steps = [], pages = [], countries = []] = await p.batch([
    sqlStatement(sql`SELECT count(*) AS visitors, coalesce(sum("step" = 2), 0) AS cart,
      coalesce(sum("step" = 3), 0) AS checkout, coalesce(sum("step" = 4), 0) AS ordered ${here}`),
    sqlStatement(sql`SELECT "path" AS key, count(*) AS n ${here}
      GROUP BY "path" ORDER BY n DESC, "path" LIMIT 10`),
    sqlStatement(sql`SELECT "country" AS key, count(*) AS n ${here} AND "country" IS NOT NULL
      GROUP BY "country" ORDER BY n DESC, "country" LIMIT 10`),
  ])
  const row = steps[0]
  return {
    visitors: Number(row?.visitors ?? 0),
    cart: Number(row?.cart ?? 0),
    checkout: Number(row?.checkout ?? 0),
    ordered: Number(row?.ordered ?? 0),
    pages: pages.map((item) => ({ path: String(item.key), visitors: Number(item.n) })),
    countries: countries.map((item) => ({ country: String(item.key), visitors: Number(item.n) })),
  }
}

export type SearchTerm = { term: string; searches: number; misses: number }
export type SearchReport = {
  from: string
  to: string
  /** Most searched first. */
  top: SearchTerm[]
  /** Searches that found nothing, most often first. */
  missed: SearchTerm[]
}

/** What visitors looked for, and what the shop could not show them. */
export async function reportSearches(
  p: Reader,
  channelId: number,
  input: { from: string; to: string },
): Promise<SearchReport> {
  const { from, to } = validateRange(input)
  const list = (order: string) =>
    sqlStatement(sql`SELECT "term", sum("searches") AS searches, sum("misses") AS misses
      FROM "search_terms" WHERE "channel_id" = ${channelId} AND "day" BETWEEN ${from} AND ${to}
      GROUP BY "term" HAVING ${sql.identifier(order)} > 0
      ORDER BY ${sql.identifier(order)} DESC, "term" LIMIT 20`)
  const rows = await p.batch([list("searches"), list("misses")])
  const [top = [], missed = []] = rows.map((terms) =>
    terms.map((row) => ({
      term: String(row.term),
      searches: Number(row.searches),
      misses: Number(row.misses),
    })),
  )
  return { from, to, top, missed }
}
