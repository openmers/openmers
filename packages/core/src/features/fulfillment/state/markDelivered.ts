import { sql } from "drizzle-orm"
import { enqueueWebhookStatements } from "../../apps/webhooks/enqueueWebhook"
import { enqueueStatement } from "../../outbox"
import type { FulfillmentCtx } from "../types"
import { applyFulfillmentState } from "./applyState"
import { loadFulfillment } from "./loadFulfillment"

/** shipped → delivered; `delivered_at` starts the withdrawal window and the derived column is refreshed. */
export async function markDelivered(
  ctx: FulfillmentCtx,
  input: { fulfillmentPublicId: string },
): Promise<void> {
  const fulfillment = await loadFulfillment(ctx, input.fulfillmentPublicId)
  await applyFulfillmentState(ctx, {
    fulfillment,
    to: "delivered",
    set: sql`, "delivered_at" = ${ctx.now}`,
    refresh: true,
    extra: async (won) => {
      const payload = { order: fulfillment.orderPublicId, fulfillment: fulfillment.publicId }
      return [
        enqueueStatement(
          ctx.platform.db,
          { kind: "event", event: "fulfillment.delivered", payload },
          ctx.now,
          won,
        ),
        ...(await enqueueWebhookStatements(ctx.platform, {
          topic: "fulfillment.delivered",
          payload,
          now: ctx.now,
          when: won,
        })),
      ]
    },
  })
}
