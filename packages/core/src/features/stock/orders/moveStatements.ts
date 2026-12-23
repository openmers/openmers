import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import { reserveLowStockStatements, type StockLowStock } from "../notify/lowStock"
import { opReindexStatements } from "../reserve/opReindex"
import { StockError, type StockLine } from "../types"

/** Lines as a table; checked whole numbers go in as literals, clear of the bound value cap. */
function linesTable(lines: readonly StockLine[]): SQL {
  const rows = lines.map(({ variantId, locationId, quantity }) => {
    for (const value of [variantId, locationId, quantity]) {
      if (!Number.isSafeInteger(value) || value < 1) {
        throw new StockError("INVALID_INPUT", "id and quantity must be positive integers")
      }
    }
    return `(${variantId}, ${locationId}, ${quantity})`
  })
  return sql.raw(
    `(SELECT column1 AS variant_id, column2 AS location_id, column3 AS n FROM (VALUES ${rows.join(", ")}))`,
  )
}

/** Every line can leave its warehouse without touching what is held for orders. */
export function canLeave(lines: readonly StockLine[]): SQL {
  return sql`NOT EXISTS (SELECT 1 FROM ${linesTable(lines)} AS req
    LEFT JOIN "stock_levels" s ON s."variant_id" = req.variant_id AND s."location_id" = req.location_id
    WHERE s."variant_id" IS NULL OR s."on_hand" - s."reserved" < req.n)`
}

/**
 * Takes the lines out of (`sign` -1) or into (+1) their warehouses for a transfer or purchase order,
 * all or none by `guard`. `guard` is read by every statement, so the row it depends on is written
 * after these.
 */
export function moveStatements(
  lines: readonly StockLine[],
  input: {
    sign: 1 | -1
    kind: "transfer" | "adjustment"
    stockOrderId: number
    origin: { reason: string | null; actorType: string; actorId: number | null }
    guard: SQL
    now: number
    lowStock?: StockLowStock
  },
): AtomicStatement[] {
  if (lines.length === 0) return []
  const { sign, guard, now, origin } = input
  const req = linesTable(lines)
  const units = sql`${sql.raw(String(sign))} * req.n`
  return [
    sqlStatement(sql`INSERT INTO "stock_levels" ("variant_id", "location_id", "created_at", "updated_at")
      SELECT req.variant_id, req.location_id, ${now}, ${now} FROM ${req} AS req WHERE ${guard}
      ON CONFLICT DO NOTHING`),
    ...(input.lowStock ? reserveLowStockStatements(input.lowStock, lines, guard) : []),
    ...opReindexStatements(lines, sign, guard, now),
    sqlStatement(sql`INSERT INTO "stock_movements"
      ("variant_id", "location_id", "kind", "quantity", "units", "ref_type", "stock_order_id",
        "reason", "actor_type", "actor_id", "created_at")
      SELECT req.variant_id, req.location_id, ${input.kind}, ${units}, ${units}, 'manual',
        ${input.stockOrderId}, ${origin.reason}, ${origin.actorType}, ${origin.actorId}, ${now}
      FROM ${req} AS req WHERE ${guard}`),
    sqlStatement(sql`UPDATE "stock_levels" SET
        "on_hand" = "on_hand" + (SELECT ${units} FROM ${req} AS req
          WHERE req.variant_id = "stock_levels"."variant_id"
            AND req.location_id = "stock_levels"."location_id"),
        "version" = "version" + 1, "updated_at" = ${now}
      WHERE ("variant_id", "location_id") IN (SELECT variant_id, location_id FROM ${req})
        AND ${guard}`),
  ]
}
