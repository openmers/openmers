import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import {
  opReindexStatements,
  reserveStatements,
  type StockLowStock,
  stockOpGuard,
} from "../../stock"
import type { AmendmentFacts } from "./amendmentFacts"
import type { AmendmentPlan } from "./amendmentPlan"

export const keyOf = (variantId: number, locationId: number) => `${variantId}:${locationId}`

/** Holds before any write: reserved stock is sellable and released stock is still reserved. */
export function stockGuard(plan: AmendmentPlan, facts: AmendmentFacts): SQL {
  const parts: SQL[] = [sql`1 = 1`]
  if (plan.reserve.length > 0) {
    parts.push(
      stockOpGuard("reserve", plan.reserve, { type: "reservation", id: facts.reservationId }),
    )
  }
  for (const line of plan.release) {
    parts.push(sql`EXISTS (SELECT 1 FROM "stock_levels" WHERE "variant_id" = ${line.variantId}
      AND "location_id" = ${line.locationId} AND "reserved" >= ${line.quantity})`)
  }
  return sql.join(parts, sql` AND `)
}

/**
 * Stock writes bound to `applied`. Increases are reserved under the order's reservation, so the
 * cancellation release (which requires a reservation movement and no release under that ref) still
 * covers new variants. Decreases are booked as `release` under the order ref for the same reason;
 * the snapshot allocation is rewritten so the cancellation releases the amended quantities.
 */
export function stockStatements(
  plan: AmendmentPlan,
  facts: AmendmentFacts,
  now: number,
  applied: SQL,
  lowStock?: StockLowStock,
): AtomicStatement[] {
  if (plan.reserve.length === 0 && plan.release.length === 0) return []
  const out: AtomicStatement[] =
    plan.reserve.length > 0
      ? reserveStatements(
          plan.reserve,
          { type: "reservation", id: facts.reservationId },
          now,
          applied,
          lowStock,
        )
      : []
  // reads the level rows before the release updates below
  if (plan.release.length > 0) out.push(...opReindexStatements(plan.release, 1, applied, now))
  for (const line of plan.release) {
    out.push(
      sqlStatement(sql`UPDATE "stock_levels" SET "reserved" = "reserved" - ${line.quantity},
          "version" = "version" + 1, "updated_at" = ${now}
        WHERE "variant_id" = ${line.variantId} AND "location_id" = ${line.locationId}
          AND ${applied}`),
      sqlStatement(sql`INSERT INTO "stock_movements"
          ("variant_id", "location_id", "kind", "quantity", "units", "ref_type", "ref_id",
            "created_at")
        SELECT ${line.variantId}, ${line.locationId}, 'release', ${-line.quantity},
          ${-line.quantity}, 'order', ${facts.orderId}, ${now} WHERE ${applied}`),
    )
  }
  out.push(
    sqlStatement(sql`UPDATE "checkout_reservations"
      SET "snapshot" = json_set("snapshot", '$.allocation', json(${JSON.stringify(plan.allocation)}))
      WHERE "id" = ${facts.reservationId} AND ${applied}`),
  )
  return out
}
