import { channels, orderLines, orders } from "@openmers/db"
import { and, eq, gte, lt, ne, type SQL, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { dayBounds } from "../time/dayBounds"
import { validateRange } from "./range"

export type ProfitItem = {
  name: string
  sku: string
  quantity: number
  sales: number
  /** `null` when no piece sold had a known cost. */
  cost: number | null
  profit: number | null
}
export type ProfitCurrency = {
  currency: string
  /** Goods without tax and shipping, after discounts and returned pieces. */
  sales: number
  /** The part of `sales` whose cost is known; `profit` = this minus `cost`. */
  costedSales: number
  cost: number
  profit: number
  /** Pieces sold without a known cost; they are in `sales` only. */
  unknownQuantity: number
  items: ProfitItem[]
}
export type ProfitReport = { from: string; to: string; currencies: ProfitCurrency[] }

const TOP = 20

/**
 * What was earned on the goods sold in the range, by each piece's cost at the time of sale. Returned and
 * paid-back pieces leave both sides, on the day of the sale.
 */
export async function reportProfit(
  p: Pick<Platform, "db">,
  channelId: number,
  input: { from: string; to: string },
  scoped?: SQL,
): Promise<ProfitReport> {
  const range = validateRange(input)
  const [channel] = await p.db
    .select({ timezone: channels.timezone })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  const timezone = channel?.timezone ?? "UTC"
  const kept = sql`("order_lines"."quantity" - coalesce((
    SELECT sum(json_extract(j.value, '$.quantity')) FROM "returns" r, json_each(r."lines") j
    WHERE r."order_id" = "order_lines"."order_id"
      AND json_extract(j.value, '$.order_line_id') = "order_lines"."id"
      AND EXISTS (SELECT 1 FROM "refunds" f WHERE f."return_id" = r."id" AND f."state" = 'settled')
  ), 0))`
  const sum = (value: SQL) => sql<number>`coalesce(sum(${value}), 0)`
  const net = sql`${orderLines.unitPriceNet} * ${kept}`
  const known = sql`${orderLines.unitCost} IS NOT NULL`
  const rows = await p.db
    .select({
      currency: orders.currency,
      name: sql<string>`max(${orderLines.name})`,
      sku: sql<string>`max(${orderLines.sku})`,
      quantity: sum(kept),
      sales: sum(net),
      knownQuantity: sum(sql`CASE WHEN ${known} THEN ${kept} ELSE 0 END`),
      costedSales: sum(sql`CASE WHEN ${known} THEN ${net} ELSE 0 END`),
      cost: sum(sql`${orderLines.unitCost} * ${kept}`),
    })
    .from(orderLines)
    .innerJoin(orders, eq(orders.id, orderLines.orderId))
    .where(
      and(
        eq(orders.channelId, channelId),
        ne(orders.state, "cancelled"),
        gte(orders.placedAt, dayBounds(range.from, timezone)[0]),
        lt(orders.placedAt, dayBounds(range.to, timezone)[1]),
        scoped,
      ),
    )
    .groupBy(orders.currency, orderLines.variantId)

  const byCurrency = new Map<string, ProfitCurrency>()
  for (const row of rows) {
    const { currency, name, sku } = row
    const into = byCurrency.get(currency) ?? {
      currency,
      sales: 0,
      costedSales: 0,
      cost: 0,
      profit: 0,
      unknownQuantity: 0,
      items: [],
    }
    byCurrency.set(currency, into)
    const quantity = Number(row.quantity)
    const sales = Number(row.sales)
    const cost = Number(row.cost)
    const costedSales = Number(row.costedSales)
    const hasCost = Number(row.knownQuantity) > 0
    into.sales += sales
    into.costedSales += costedSales
    into.cost += cost
    into.profit += costedSales - cost
    into.unknownQuantity += quantity - Number(row.knownQuantity)
    if (quantity === 0) continue
    into.items.push({
      name,
      sku,
      quantity,
      sales,
      cost: hasCost ? cost : null,
      profit: hasCost ? costedSales - cost : null,
    })
  }
  for (const entry of byCurrency.values()) {
    entry.items.sort((a, b) => (b.profit ?? -Infinity) - (a.profit ?? -Infinity))
    entry.items.splice(TOP)
  }
  return {
    from: range.from,
    to: range.to,
    currencies: [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency)),
  }
}
