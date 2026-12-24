import { channels } from "@openmers/db"
import { eq, type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { dayBounds } from "../time/dayBounds"
import { validateRange } from "./range"

export const BREAKDOWNS = [
  "product",
  "collection",
  "vendor",
  "product_type",
  "country",
  "discount",
] as const
export type Breakdown = (typeof BREAKDOWNS)[number]

export type BreakdownItem = {
  /** Empty when the orders say nothing about it, such as a product without a vendor. */
  name: string
  orders: number
  /** Pieces sold, returned ones included. */
  quantity: number
  /** Pieces that came back and were paid back. */
  returned: number
  /** Goods without tax and shipping, after discounts and returned pieces. */
  sales: number
  /** What the discount took off; only for `discount`. */
  discount: number | null
}
export type BreakdownReport = {
  from: string
  to: string
  by: Breakdown
  currencies: { currency: string; items: BreakdownItem[] }[]
}

const TOP = 50

const clean = (value: SQL) => sql`trim(coalesce(${value}, ''))`

/** What the lines are grouped by, and the tables that know it. */
const LINE_KEYS: Record<Exclude<Breakdown, "country" | "discount">, { key: SQL; joins: SQL }> = {
  product: {
    key: sql`p."id"`,
    joins: sql``,
  },
  vendor: { key: clean(sql`p."vendor"`), joins: sql`` },
  product_type: { key: clean(sql`p."product_type"`), joins: sql`` },
  // a product in two collections counts in both
  collection: {
    key: sql`c."id"`,
    joins: sql`JOIN "collection_variants" cv ON cv."variant_id" = l."variant_id"
      JOIN "collections" c ON c."id" = cv."collection_id" AND c."deleted_at" IS NULL`,
  },
}

/** Shown name of a group; the shop's own language first. */
function nameOf(by: Breakdown, lang: string): SQL {
  const translated = (kind: "product" | "collection") => sql`coalesce((
    SELECT t."name" FROM ${sql.identifier(`${kind}_translations`)} t
    WHERE t.${sql.identifier(`${kind}_id`)} = g."key" ORDER BY t."lang" <> ${lang} LIMIT 1), '')`
  return by === "product" || by === "collection" ? translated(by) : sql`g."key"`
}

/** Sales of the range by country, discount or what the products are. */
export async function reportBreakdown(
  p: Pick<Platform, "db" | "batch">,
  channelId: number,
  input: { from: string; to: string; by: Breakdown },
  scoped?: SQL,
): Promise<BreakdownReport> {
  const range = validateRange(input)
  const { by } = input
  const [channel] = await p.db
    .select({ timezone: channels.timezone, lang: channels.defaultLang })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  const timezone = channel?.timezone ?? "UTC"
  const lines = sql`lines AS (
    SELECT "orders"."id" AS order_id, "orders"."currency" AS currency, ol."variant_id" AS variant_id,
      "orders"."shipping_address" AS ship, "orders"."billing_address" AS bill,
      ol."unit_price_net" AS net, ol."quantity" AS quantity, coalesce((
        SELECT sum(json_extract(j.value, '$.quantity')) FROM "returns" r, json_each(r."lines") j
        WHERE r."order_id" = ol."order_id" AND json_extract(j.value, '$.order_line_id') = ol."id"
          AND EXISTS (SELECT 1 FROM "refunds" f WHERE f."return_id" = r."id" AND f."state" = 'settled')
      ), 0) AS returned
    FROM "orders" JOIN "order_lines" ol ON ol."order_id" = "orders"."id"
    WHERE "orders"."channel_id" = ${channelId} AND "orders"."state" <> 'cancelled'
      AND "orders"."placed_at" >= ${dayBounds(range.from, timezone)[0]}
      AND "orders"."placed_at" < ${dayBounds(range.to, timezone)[1]}
      ${scoped ? sql`AND ${scoped}` : sql``})`
  const sums = sql`sum(l.quantity) AS quantity, sum(l.returned) AS returned,
    sum(l.net * (l.quantity - l.returned)) AS sales`
  // orders first, so an order counts once per country and per discount
  const perOrder = sql`per_order AS (SELECT l.order_id, l.currency, max(l.ship) AS ship,
    max(l.bill) AS bill, ${sums} FROM lines l GROUP BY l.order_id, l.currency)`
  const country = (column: SQL) =>
    sql`CASE WHEN json_valid(${column}) THEN json_extract(${column}, '$.country') END`

  const groups =
    by === "country"
      ? sql`, ${perOrder}, g AS (
          SELECT coalesce(${country(sql`o.ship`)}, ${country(sql`o.bill`)}, '') AS "key", o.currency,
            count(*) AS orders, sum(o.quantity) AS quantity, sum(o.returned) AS returned,
            sum(o.sales) AS sales, NULL AS discount
          FROM per_order o GROUP BY 1, 2)`
      : by === "discount"
        ? sql`, ${perOrder}, a AS (
            SELECT "order_id", coalesce("description", '') AS name, sum("amount") AS amount
            FROM "order_adjustments" WHERE "order_id" IN (SELECT order_id FROM per_order)
              -- paying with store credit is stored next to the discounts, but is none
              AND NOT ("source" = 'manual' AND "description" IS 'Store credit') GROUP BY 1, 2),
          g AS (
            SELECT a.name AS "key", o.currency, count(*) AS orders, sum(o.quantity) AS quantity,
              sum(o.returned) AS returned, sum(o.sales) AS sales, abs(sum(a.amount)) AS discount
            FROM per_order o JOIN a ON a."order_id" = o.order_id GROUP BY 1, 2)`
        : sql`, g AS (
            SELECT ${LINE_KEYS[by].key} AS "key", l.currency, count(DISTINCT l.order_id) AS orders,
              ${sums}, NULL AS discount
            FROM lines l JOIN "product_variants" v ON v."id" = l.variant_id
            JOIN "products" p ON p."id" = v."product_id" ${LINE_KEYS[by].joins} GROUP BY 1, 2)`
  const [rows = []] = await p.batch([
    sqlStatement(sql`WITH ${lines} ${groups}
      SELECT ${nameOf(by, channel?.lang ?? "en")} AS name, g.* FROM g
      ORDER BY g.currency, g.sales DESC, name`),
  ])

  const currencies = new Map<string, BreakdownItem[]>()
  for (const row of rows) {
    const currency = String(row.currency)
    const items = currencies.get(currency) ?? []
    currencies.set(currency, items)
    if (items.length >= TOP) continue
    items.push({
      name: String(row.name ?? ""),
      orders: Number(row.orders),
      quantity: Number(row.quantity),
      returned: Number(row.returned),
      sales: Number(row.sales),
      discount: row.discount === null ? null : Number(row.discount),
    })
  }
  return {
    from: range.from,
    to: range.to,
    by,
    currencies: [...currencies].map(([currency, items]) => ({ currency, items })),
  }
}
