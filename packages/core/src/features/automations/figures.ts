import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import type { AutomationFigures } from "./types"

const DAY_MS = 86_400_000
const PREFIX = "automation-"

/** Adds figures up; money only within one currency. */
export function sumFigures(all: readonly AutomationFigures[]): AutomationFigures {
  const sales = new Map<string, number>()
  const total = { sent: 0, clicks: 0, orders: 0 }
  for (const one of all) {
    total.sent += one.sent
    total.clicks += one.clicks
    total.orders += one.orders
    for (const { currency, amount } of one.sales)
      sales.set(currency, (sales.get(currency) ?? 0) + amount)
  }
  return { ...total, sales: [...sales].map(([currency, amount]) => ({ currency, amount })) }
}

/**
 * What each message of the shop brought in the last `days` days, by its internal id. An order belongs to
 * the last way its buyer came in that day; no cookie is set, so an earlier day is not known.
 */
export async function messageFigures(
  p: Pick<Platform, "batch">,
  channelId: number,
  days: number,
  now: number,
): Promise<Map<number, AutomationFigures>> {
  const from = now - days * DAY_MS
  const like = `${PREFIX}%`
  const [sent = [], clicks = [], orders = []] = await p.batch([
    sqlStatement(sql`SELECT s."message_id" AS id, count(*) AS n FROM "automation_sends" s
      JOIN "automation_messages" msg ON msg."id" = s."message_id"
      JOIN "automations" a ON a."id" = msg."automation_id"
      WHERE a."channel_id" = ${channelId} AND s."sent_at" > ${from} GROUP BY s."message_id"`),
    sqlStatement(sql`SELECT "campaign", count(*) AS n FROM "visits"
      WHERE "channel_id" = ${channelId} AND "day" >= ${new Date(from).toISOString().slice(0, 10)}
        AND "campaign" LIKE ${like} GROUP BY "campaign"`),
    sqlStatement(sql`SELECT s."campaign", o."currency", count(*) AS n, sum(o."total_gross") AS amount
      FROM "orders" o JOIN "order_sources" s ON s."order_id" = o."id"
      WHERE o."channel_id" = ${channelId} AND o."state" <> 'cancelled' AND o."placed_at" > ${from}
        AND s."campaign" LIKE ${like} GROUP BY s."campaign", o."currency"`),
  ])
  const all = new Map<number, AutomationFigures>()
  const add = (id: number, more: Partial<AutomationFigures>) => {
    const none = { sent: 0, clicks: 0, orders: 0, sales: [] }
    all.set(id, sumFigures([all.get(id) ?? none, { ...none, ...more }]))
  }
  const idOf = (campaign: unknown) => Number(String(campaign).slice(PREFIX.length))
  for (const row of sent) add(Number(row.id), { sent: Number(row.n) })
  for (const row of clicks) add(idOf(row.campaign), { clicks: Number(row.n) })
  for (const row of orders)
    add(idOf(row.campaign), {
      orders: Number(row.n),
      sales: [{ currency: String(row.currency), amount: Number(row.amount) }],
    })
  return all
}
