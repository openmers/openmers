import { sql } from "drizzle-orm"
import { enqueueWebhookStatements } from "../../apps/webhooks/enqueueWebhook"
import { enqueueStatement } from "../../outbox"
import { carrierPage } from "../create/carrierPage"
import type { FulfillmentCtx } from "../types"
import { applyFulfillmentState } from "./applyState"
import { loadFulfillment } from "./loadFulfillment"

/** pending → shipped, optionally filling in the carrier and tracking number. */
export async function markShipped(
  ctx: FulfillmentCtx,
  input: {
    fulfillmentPublicId: string
    carrier?: string
    trackingNumber?: string
    trackingUrl?: string
  },
): Promise<void> {
  const fulfillment = await loadFulfillment(ctx, input.fulfillmentPublicId)
  const carrier = input.carrier === undefined ? sql`` : sql`, "carrier" = ${input.carrier || null}`
  const tracking =
    input.trackingNumber === undefined
      ? sql``
      : sql`, "tracking_number" = ${input.trackingNumber || null}`
  const template = await carrierPage(ctx, input)
  const page = template === null ? sql`` : sql`, "tracking_url_template" = ${template}`
  await applyFulfillmentState(ctx, {
    fulfillment,
    to: "shipped",
    set: sql`${carrier}${tracking}${page}`,
    refresh: false,
    extra: async (won) => {
      const payload = { order: fulfillment.orderPublicId, fulfillment: fulfillment.publicId }
      return [
        enqueueStatement(
          ctx.platform.db,
          { kind: "event", event: "fulfillment.shipped", payload },
          ctx.now,
          won,
        ),
        ...(await enqueueWebhookStatements(ctx.platform, {
          topic: "fulfillment.shipped",
          payload,
          now: ctx.now,
          when: won,
        })),
      ]
    },
  })
}
