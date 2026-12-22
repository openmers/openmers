import { sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import type { CustomerAddress } from "../../customers"
import { jsonRecord } from "../queries/jsonRecord"
import { type OrderAdminCtx, orderAudit } from "../transitions/transitionOrder"
import { OrderError } from "../types"

/** Something is still to be sent, so a corrected address can reach the parcel. */
const openSql = sql`"orders"."state" = 'placed'
  AND "orders"."fulfillment_status" IN ('unfulfilled', 'partially_fulfilled')`

/**
 * Corrects where an order goes. Amounts and tax stay as paid, which is why the country is fixed. The
 * audit row names the changed fields only, never the address itself.
 */
export async function setShippingAddress(
  ctx: OrderAdminCtx,
  input: { orderPublicId: string; address: CustomerAddress },
): Promise<void> {
  const where = sql`"orders"."public_id" = ${input.orderPublicId}
    AND "orders"."channel_id" = ${ctx.channelId}`
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "shipping_address" FROM "orders" WHERE ${where}`),
  ])
  if (!rows[0]) throw new OrderError("NOT_FOUND", "order not found")
  const before = jsonRecord(rows[0].shipping_address)
  if (!before) throw new OrderError("INVALID_TRANSITION", "The order has no shipping address.")
  const after: Record<string, unknown> = { ...input.address }
  if (String(before.country).toUpperCase() !== after.country) {
    throw new OrderError("INVALID_INPUT", "The country of a placed order cannot change.")
  }
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => (before[key] ?? null) !== (after[key] ?? null),
  )
  if (fields.length === 0) return
  const won = sql`EXISTS (SELECT 1 FROM "orders" WHERE ${where} AND ${openSql})`
  const result = await ctx.platform.atomic([
    orderAudit(ctx, input.orderPublicId, { shippingAddressFields: fields }, won),
    sqlStatement(sql`UPDATE "orders" SET "shipping_address" = ${JSON.stringify(after)},
        "shipping_region" = ${input.address.region ?? null}, "updated_at" = ${ctx.now}
      WHERE ${where} AND ${openSql}`),
  ])
  if (!affected(result, 1)) {
    throw new OrderError("INVALID_TRANSITION", "The order is closed or already shipped.")
  }
}
