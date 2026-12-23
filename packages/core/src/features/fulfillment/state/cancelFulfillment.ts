import { type SQL, sql } from "drizzle-orm"
import { lineStock } from "../../../lib/setParts"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import { type FulfillmentCtx, FulfillmentError } from "../types"
import { applyFulfillmentState } from "./applyState"
import { type FulfillmentRow, loadFulfillment } from "./loadFulfillment"

type RestoreLine = {
  quantity: number
  variant_id: number
  location_id: number | null
  ordered: number
  stock_units: number
}

/**
 * pending → cancelled: undoes the shipment's stock commit. The units go back to `on_hand` (a
 * `return` movement) and to `reserved` (a `reservation` movement), both `ref_type = 'fulfillment'`,
 * so the order's reservation is whole again and a later order cancel or re-ship moves it once.
 * A stock-exception order reserved nothing, so only `on_hand` comes back. A completed order is
 * closed: its shipments cannot be cancelled (checked up front and again in the write).
 */
export async function cancelFulfillment(
  ctx: FulfillmentCtx,
  input: { fulfillmentPublicId: string },
): Promise<void> {
  const fulfillment = await loadFulfillment(ctx, input.fulfillmentPublicId)
  if (fulfillment.orderState === "completed") {
    throw new FulfillmentError("CONFLICT", "order is completed")
  }
  const [lines = []] = await ctx.platform.batch([
    // one row per stock row behind a line: a set has one per component; a line split over
    // warehouses wrote down what this shipment took
    sqlStatement(sql`SELECT fl."quantity", ${lineStock.locationId} AS "location_id",
        l."quantity" AS "ordered", ${lineStock.units} AS "stock_units",
        ${lineStock.variantId} AS "variant_id" FROM "fulfillment_lines" fl
      JOIN "order_lines" l ON l."id" = fl."order_line_id" ${lineStock.join}
      WHERE fl."fulfillment_id" = ${fulfillment.id} AND fl."stock_sources" IS NULL
      UNION ALL SELECT 1, json_extract(s."value", '$.locationId'), 1,
        json_extract(s."value", '$.units'), json_extract(s."value", '$.variantId')
      FROM "fulfillment_lines" fl, json_each(fl."stock_sources") s
      WHERE fl."fulfillment_id" = ${fulfillment.id}`),
  ])
  await applyFulfillmentState(ctx, {
    fulfillment,
    to: "cancelled",
    guard: sql`EXISTS (SELECT 1 FROM "orders" WHERE "id" = ${fulfillment.orderId}
      AND "state" <> 'completed')`,
    extra: (won) => restoreStatements(lines as RestoreLine[], fulfillment, ctx.now, won),
    refresh: true,
  })
}

function restoreStatements(
  lines: RestoreLine[],
  fulfillment: FulfillmentRow,
  now: number,
  when: SQL,
): AtomicStatement[] {
  const out: AtomicStatement[] = []
  const exception = fulfillment.stockException
  const kinds = exception
    ? sql`SELECT 'return' AS kind`
    : sql`SELECT 'return' AS kind UNION ALL SELECT 'reservation'`
  const reserved = (units: number) =>
    exception ? sql`` : sql`"reserved" = "reserved" + ${units}, `
  for (const line of lines) {
    if (line.location_id == null) continue
    const units = Math.round((line.quantity * line.stock_units) / line.ordered)
    if (units <= 0) continue
    out.push(
      sqlStatement(sql`INSERT INTO "stock_movements"
        ("variant_id", "location_id", "kind", "quantity", "units", "ref_type", "ref_id", "created_at")
        SELECT ${line.variant_id}, ${line.location_id}, kind, ${units}, ${units},
          'fulfillment', ${fulfillment.id}, ${now} FROM (${kinds}) WHERE ${when}`),
      sqlStatement(sql`UPDATE "stock_levels" SET "on_hand" = "on_hand" + ${units},
          ${reserved(units)}"version" = "version" + 1, "updated_at" = ${now}
        WHERE "variant_id" = ${line.variant_id} AND "location_id" = ${line.location_id}
          AND ${when}`),
    )
  }
  return out
}
