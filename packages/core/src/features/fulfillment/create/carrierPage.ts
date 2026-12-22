import { sql } from "drizzle-orm"
import { knownCarrierPage } from "../../../lib/carriers"
import { TRACKING_PLACEHOLDER, trackingTemplate } from "../../../lib/tracking"
import { sqlStatement } from "../../../platform"
import type { FulfillmentCtx } from "../types"

/**
 * Tracking page to store on a shipment: the pasted one, else the one last pasted for the same carrier
 * in this channel, else the page of a carrier we know. `null` when none exists.
 */
export async function carrierPage(
  ctx: Pick<FulfillmentCtx, "platform" | "channelId">,
  input: { carrier?: string; trackingNumber?: string; trackingUrl?: string },
): Promise<string | null> {
  if (input.trackingUrl) return trackingTemplate(input.trackingUrl, input.trackingNumber)
  if (!input.carrier) return null
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT f."tracking_url_template" AS "template" FROM "fulfillments" f
      JOIN "orders" o ON o."id" = f."order_id"
      WHERE o."channel_id" = ${ctx.channelId} AND lower(f."carrier") = lower(${input.carrier})
        AND instr(f."tracking_url_template", ${TRACKING_PLACEHOLDER}) > 0
      ORDER BY f."id" DESC LIMIT 1`),
  ])
  return rows[0] ? String(rows[0].template) : knownCarrierPage(input.carrier)
}
