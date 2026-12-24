import { sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../customers/account/auditActor"
import { carrierPage } from "../create/carrierPage"
import { type FulfillmentCtx, FulfillmentError } from "../types"
import { loadFulfillment } from "./loadFulfillment"

/**
 * Corrects the carrier or number of a parcel that has not arrived. What is left out stays, "" clears
 * it. The customer's order page follows at once; no mail goes out (the shipping mail can be resent).
 */
export async function updateTracking(
  ctx: FulfillmentCtx,
  input: {
    fulfillmentPublicId: string
    carrier?: string
    trackingNumber?: string
    trackingUrl?: string
  },
): Promise<void> {
  const { publicId, state } = await loadFulfillment(ctx, input.fulfillmentPublicId)
  if (state !== "pending" && state !== "shipped") {
    throw new FulfillmentError("CONFLICT", `a ${state} shipment cannot be changed`)
  }
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "carrier", "tracking_number", "tracking_url_template"
      FROM "fulfillments" WHERE "public_id" = ${publicId}`),
  ])
  const text = (value: unknown) => (value == null ? "" : String(value))
  const before = { carrier: text(rows[0]?.carrier), number: text(rows[0]?.tracking_number) }
  const carrier = input.carrier ?? before.carrier
  const number = input.trackingNumber ?? before.number
  const same = carrier === before.carrier && number === before.number && !input.trackingUrl
  // a page pasted for the old parcel says nothing about another number
  const page = same
    ? (rows[0]?.tracking_url_template ?? null)
    : await carrierPage(ctx, { carrier, trackingNumber: number, trackingUrl: input.trackingUrl })
  const open = sql`"public_id" = ${publicId} AND "state" = ${state}`
  const result = await ctx.platform.atomic([
    auditStatement(
      ctx.platform.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "orders:write",
        entityType: "fulfillment",
        entityPublicId: publicId,
        channelId: ctx.channelId,
        before: { carrier: before.carrier, trackingNumber: before.number },
        after: { carrier, trackingNumber: number },
        requestId: ctx.requestId,
      },
      ctx.now,
      sql`EXISTS (SELECT 1 FROM "fulfillments" WHERE ${open})`,
    ),
    sqlStatement(sql`UPDATE "fulfillments" SET "carrier" = ${carrier || null},
      "tracking_number" = ${number || null}, "tracking_url_template" = ${page},
      "updated_at" = ${ctx.now} WHERE ${open}`),
  ])
  if (!affected(result, 1)) throw new FulfillmentError("CONFLICT", "fulfillment state changed")
}
