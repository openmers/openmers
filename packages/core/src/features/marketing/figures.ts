import { channels } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { dayBounds, validateRange } from "../reports"
import { channelCampaigns, type MarketingCampaign } from "./read"

/** What one way in brought. Sales are order totals per currency, never added up across them. */
export type Figures = {
  visitors: number
  /** Visitors with a full cart, and who reached the checkout. */
  cart: number
  checkout: number
  orders: number
  sales: { currency: string; amount: number }[]
}

export type MarketingReport = {
  from: string
  to: string
  campaigns: (MarketingCampaign & { figures: Figures; sources: (Figures & { source: string })[] })[]
  /** `utm_campaign` names no campaign counts. */
  unassigned: (Figures & { code: string })[]
  /** Every visit and order by where it came from; empty = direct, `null` = nobody saw them come. */
  sources: (Figures & { source: string | null })[]
}

type Row = Omit<Figures, "sales"> & {
  source: string | null
  campaign: string
  currency?: string
  amount: number
}

function sum(rows: readonly Row[]): Figures {
  const total = { visitors: 0, cart: 0, checkout: 0, orders: 0 }
  const sales = new Map<string, number>()
  for (const row of rows) {
    total.visitors += row.visitors
    total.cart += row.cart
    total.checkout += row.checkout
    total.orders += row.orders
    if (row.currency) sales.set(row.currency, (sales.get(row.currency) ?? 0) + row.amount)
  }
  return { ...total, sales: [...sales].map(([currency, amount]) => ({ currency, amount })) }
}

/** The same rows by one of their columns, the best sellers first. */
function groups<K>(rows: readonly Row[], keyOf: (row: Row) => K): [K, Figures][] {
  const by = new Map<K, Row[]>()
  for (const row of rows) by.set(keyOf(row), [...(by.get(keyOf(row)) ?? []), row])
  return [...by]
    .map(([key, items]): [K, Figures] => [key, sum(items)])
    .sort(([, a], [, b]) => b.orders - a.orders || b.visitors - a.visitors)
}

/**
 * Visitors and sales of the range by campaign and by source. An order belongs to the last way its buyer
 * came in that day; no cookie is set, so an earlier day is not known.
 */
export async function reportMarketing(
  p: Pick<Platform, "db" | "batch">,
  channelId: number,
  input: { from: string; to: string },
): Promise<MarketingReport> {
  const { from, to } = validateRange(input)
  const [[channel], campaigns] = await Promise.all([
    p.db.select({ timezone: channels.timezone }).from(channels).where(eq(channels.id, channelId)),
    channelCampaigns(p.db, channelId),
  ])
  const timezone = channel?.timezone ?? "UTC"
  const [visits = [], orders = []] = await p.batch([
    sqlStatement(sql`SELECT "source", "campaign", count(*) AS visitors, sum("step" >= 2) AS cart,
        sum("step" >= 3) AS checkout FROM "visits"
      WHERE "channel_id" = ${channelId} AND "day" BETWEEN ${from} AND ${to} GROUP BY "source", "campaign"`),
    sqlStatement(sql`SELECT s."source", coalesce(s."campaign", '') AS campaign, o."currency",
        count(*) AS orders, sum(o."total_gross") AS amount
      FROM "orders" o LEFT JOIN "order_sources" s ON s."order_id" = o."id"
      WHERE o."channel_id" = ${channelId} AND o."state" <> 'cancelled'
        AND o."placed_at" >= ${dayBounds(from, timezone)[0]} AND o."placed_at" < ${dayBounds(to, timezone)[1]}
      GROUP BY s."source", s."campaign", o."currency"`),
  ])
  const rows = [...visits, ...orders].map(
    (row): Row => ({
      source: row.source === null ? null : String(row.source),
      campaign: String(row.campaign),
      visitors: Number(row.visitors ?? 0),
      cart: Number(row.cart ?? 0),
      checkout: Number(row.checkout ?? 0),
      orders: Number(row.orders ?? 0),
      amount: Number(row.amount ?? 0),
      ...(row.currency ? { currency: String(row.currency) } : {}),
    }),
  )
  const taken = new Set(campaigns.flatMap(({ code, also }) => [code, ...also]))
  const bySource = (of: readonly Row[]) => groups(of, (row) => row.source ?? "")
  return {
    from,
    to,
    campaigns: campaigns.map((campaign) => {
      const own = new Set([campaign.code, ...campaign.also])
      const mine = rows.filter((row) => own.has(row.campaign))
      const sources = bySource(mine).map(([source, figures]) => ({ source, ...figures }))
      return { ...campaign, figures: sum(mine), sources }
    }),
    unassigned: groups(
      rows.filter((row) => row.campaign !== "" && !taken.has(row.campaign)),
      (row) => row.campaign,
    )
      .slice(0, 50)
      .map(([code, figures]) => ({ code, ...figures })),
    sources: groups(rows, (row) => row.source)
      .slice(0, 50)
      .map(([source, figures]) => ({ source, ...figures })),
  }
}
