import { enqueueWebhookStatements } from "../../apps/webhooks/enqueueWebhook"
import { enqueueStatement } from "../../outbox"
import { applyReturnState } from "./applyState"
import { loadReturn } from "./loadReturn"
import type { ReturnCtx } from "./types"

/** requested → approved; the guarded event lets a lost race emit nothing. */
export async function approveReturn(
  ctx: ReturnCtx,
  input: { returnPublicId: string },
): Promise<void> {
  const ret = await loadReturn(ctx, input.returnPublicId)
  await applyReturnState(ctx, {
    ret,
    to: "approved",
    expectShipment: true,
    extra: async (won) => {
      const payload = { order: ret.orderPublicId, return: ret.publicId }
      return [
        enqueueStatement(
          ctx.platform.db,
          { kind: "event", event: "return.approved", payload },
          ctx.now,
          won,
        ),
        ...(await enqueueWebhookStatements(ctx.platform, {
          topic: "return.approved",
          payload,
          now: ctx.now,
          when: won,
        })),
      ]
    },
  })
}
