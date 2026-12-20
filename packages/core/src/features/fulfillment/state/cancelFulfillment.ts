import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import type { FulfillmentCtx } from "../types"
import { applyFulfillmentState } from "./applyState"
import { loadFulfillment } from "./loadFulfillment"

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
 */
export async function cancelFulfillment(
  ctx: FulfillmentCtx,
  input: { fulfillmentPublicId: string },
): Promise<void> {
  const fulfillment = await loadFulfillment(ctx, input.fulfillmentPublicId)
  const [lines = []] = await ctx.platform.batch([
    // `variant_id` is the stock row's variant: a bundle line restores its base variant's stock
    sqlStatement(sql`SELECT fl."quantity", l."location_id", l."quantity" AS "ordered",
        l."stock_units", coalesce((SELECT "base_variant_id" FROM "product_variants" WHERE "id" = l."variant_id"),
          l."variant_id") AS "variant_id" FROM "fulfillment_lines" fl
      JOIN "order_lines" l ON l."id" = fl."order_line_id"
      WHERE fl."fulfillment_id" = ${fulfillment.id}`),
  ])
  await applyFulfillmentState(ctx, {
    fulfillment,
    to: "cancelled",
    extra: (won) => restoreStatements(lines as RestoreLine[], fulfillment.id, ctx.now, won),
    refresh: true,
  })
}

function restoreStatements(
  lines: RestoreLine[],
  fulfillmentId: number,
  now: number,
  when: SQL,
): AtomicStatement[] {
  const out: AtomicStatement[] = []
  for (const line of lines) {
    if (line.location_id == null) continue
    const units = Math.round((line.quantity * line.stock_units) / line.ordered)
    if (units <= 0) continue
    out.push(
      sqlStatement(sql`INSERT INTO "stock_movements"
        ("variant_id", "location_id", "kind", "quantity", "units", "ref_type", "ref_id", "created_at")
        SELECT ${line.variant_id}, ${line.location_id}, kind, ${units}, ${units},
          'fulfillment', ${fulfillmentId}, ${now} FROM (SELECT 'return' AS kind
            UNION ALL SELECT 'reservation') WHERE ${when}`),
      sqlStatement(sql`UPDATE "stock_levels" SET "on_hand" = "on_hand" + ${units},
          "reserved" = "reserved" + ${units},
          "version" = "version" + 1, "updated_at" = ${now}
        WHERE "variant_id" = ${line.variant_id} AND "location_id" = ${line.location_id}
          AND ${when}`),
    )
  }
  return out
}
