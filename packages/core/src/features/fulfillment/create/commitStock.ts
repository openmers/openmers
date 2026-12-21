import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import { lowStockStatements, type StockLine, type StockLowStock } from "../../stock"

type Row = { variantId: number; locationId: number; units: number }

function aggregate(lines: readonly StockLine[]): Row[] {
  const by = new Map<string, Row>()
  for (const line of lines) {
    const key = `${line.variantId}:${line.locationId}`
    const prev = by.get(key)
    by.set(key, {
      variantId: line.variantId,
      locationId: line.locationId,
      units: (prev?.units ?? 0) + line.quantity,
    })
  }
  return [...by.values()]
}

function requestTable(rows: readonly Row[]): string {
  const values = rows.map((r) => `(${r.variantId}, ${r.locationId}, ${r.units})`).join(", ")
  return `(SELECT column1 AS variant_id, column2 AS location_id, column3 AS n FROM (VALUES ${values}))`
}

// A stock-exception order reserved nothing, so it may ship only from free on-hand: units held by
// other orders' reservations stay untouched.
function holdsSql(req: string, exception: boolean): SQL {
  const short = exception
    ? sql`s."on_hand" - s."reserved" < req.n`
    : sql`s."reserved" < req.n OR s."on_hand" < req.n`
  return sql`NOT EXISTS (SELECT 1 FROM ${sql.raw(req)} AS req
    LEFT JOIN "stock_levels" s ON s."variant_id" = req.variant_id AND s."location_id" = req.location_id
    WHERE s."variant_id" IS NULL OR ${short})`
}

/** Whether every level still holds what the shipment commits; `undefined` when nothing is committed. */
export function commitStockHolds(lines: readonly StockLine[], exception = false): SQL | undefined {
  const rows = aggregate(lines)
  return rows.length === 0 ? undefined : holdsSql(requestTable(rows), exception)
}

/**
 * Commit the shipped quantities the way the stock commit does (`reserved −`, `on_hand −`, one
 * `sale` movement) but per shipment: the guard is the reservation counter, so partial shipments
 * against one reservation keep working. `ref_type = 'fulfillment'` ties the movement to this row.
 * A stock-exception order (`exception`) lowers `on_hand` only, guarded by the free units.
 */
export function commitStockStatements(
  lines: readonly StockLine[],
  fulfillmentPublicId: string,
  now: number,
  won: SQL,
  lowStock?: StockLowStock,
  exception = false,
): AtomicStatement[] {
  const rows = aggregate(lines)
  if (rows.length === 0) return []
  const req = requestTable(rows)
  const guard = sql`${won} AND ${holdsSql(req, exception)}`
  const n = `(SELECT req.n FROM ${req} AS req
    WHERE req.variant_id = "stock_levels"."variant_id" AND req.location_id = "stock_levels"."location_id")`
  // A normal shipment lowers on_hand and reserved together, so sellable does not change (zero
  // delta, nothing emitted); an exception shipment takes free units, so sellable drops by n.
  const lowStockRows = lowStock
    ? lowStockStatements(
        { db: lowStock.db },
        lowStock,
        rows.map((row) =>
          exception
            ? { variantId: row.variantId, delta: -row.units, locationId: row.locationId }
            : { variantId: row.variantId, delta: 0 },
        ),
        guard,
      )
    : []
  const reserved = exception ? sql`` : sql`"reserved" = "reserved" - ${sql.raw(n)}, `
  return [
    ...lowStockRows,
    sqlStatement(sql`INSERT INTO "stock_movements"
        ("variant_id", "location_id", "kind", "quantity", "units", "ref_type", "ref_id", "created_at")
      SELECT req.variant_id, req.location_id, 'sale', -req.n, -req.n, 'fulfillment',
        (SELECT "id" FROM "fulfillments" WHERE "public_id" = ${fulfillmentPublicId}), ${now}
      FROM ${sql.raw(req)} AS req WHERE ${guard}`),
    sqlStatement(sql`UPDATE "stock_levels"
      SET ${reserved}"on_hand" = "on_hand" - ${sql.raw(n)},
        "version" = "version" + 1, "updated_at" = ${now}
      WHERE ("variant_id", "location_id") IN (SELECT variant_id, location_id FROM ${sql.raw(req)})
        AND ${guard}`),
  ]
}
