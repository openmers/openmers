import { type SQL, sql } from "drizzle-orm"
import { parseJsonOr } from "../../../lib/json"
import { remainingPool, type StockSource, takeUnits } from "../../../lib/stockSources"

export type ShippedLine = {
  id: number
  quantity: number
  /** Set when the line leaves from several warehouses: which units this shipment takes. */
  sources: StockSource[] | null
}

type StockRow = {
  id: number
  variant_id: number
  location_id: number | null
  quantity: number
  stock_units: number
  /** `order_lines.stock_sources` as stored; `null` for a line with one warehouse per stock row. */
  split: unknown
  /** `stock_sources` of the line's live shipments, as a JSON array of arrays. */
  shipped: unknown
}

/** Columns `shippedLines` reads next to `lineStock`, for the order line aliased `l`. */
export const splitColumns: SQL = sql`l."stock_sources" AS "split",
  (SELECT json_group_array(json(fl."stock_sources")) FROM "fulfillment_lines" fl
    JOIN "fulfillments" f ON f."id" = fl."fulfillment_id"
    WHERE fl."order_line_id" = l."id" AND f."state" <> 'cancelled'
      AND fl."stock_sources" IS NOT NULL) AS "shipped"`

const sourcesOf = (value: unknown): StockSource[] =>
  typeof value === "string" ? parseJsonOr<StockSource[]>(value, []) : []

/** The shipped quantity of a stock row, exact because `stock_units = ordered × factor`. */
const unitsOf = (quantity: number, row: StockRow) =>
  Math.round((quantity * Number(row.stock_units)) / Number(row.quantity))

/**
 * Stock units each requested line takes, and where from. A line split over warehouses uses what its
 * earlier live shipments left there, in the order the units were reserved.
 */
export function shippedLines(
  requested: readonly { id: number; quantity: number }[],
  rows: readonly StockRow[],
): { lines: ShippedLine[]; stock: StockSource[] } {
  const stock: StockSource[] = []
  const lines = requested.map((line): ShippedLine => {
    const own = rows.filter((row) => Number(row.id) === line.id && row.location_id != null)
    const first = own[0]
    if (!first?.split) {
      for (const row of own) {
        const units = unitsOf(line.quantity, row)
        const locationId = Number(row.location_id)
        if (units > 0) stock.push({ variantId: Number(row.variant_id), locationId, units })
      }
      return { ...line, sources: null }
    }
    const shipped =
      typeof first.shipped === "string" ? parseJsonOr<StockSource[][]>(first.shipped, []) : []
    const pool = remainingPool(sourcesOf(first.split), shipped.flat())
    const totals = new Map<number, number>()
    for (const row of own) {
      const id = Number(row.variant_id)
      totals.set(id, (totals.get(id) ?? 0) + Number(row.stock_units))
    }
    const sources = [...totals].flatMap(([variantId, total]) =>
      takeUnits(pool, variantId, unitsOf(line.quantity, { ...first, stock_units: total })),
    )
    stock.push(...sources)
    return { ...line, sources }
  })
  return { lines, stock }
}
