import { sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../catalog/products/types"
import { createDraftOrder, deleteDraftOrder } from "./saveDraft"
import { type DraftOrderCtx, DraftOrderError, type DraftOrderInput } from "./types"

/**
 * Starts the draft that replaces the goods of a return that is still under way. From then on the
 * return is received without a refund; deleting the draft before that brings the refund back.
 */
export async function createExchangeDraft(
  ctx: DraftOrderCtx,
  returnPublicId: string,
  input: DraftOrderInput,
): Promise<{ id: string }> {
  const { id } = await createDraftOrder(ctx, input)
  const open = sql`(SELECT r."id" FROM "returns" r WHERE r."public_id" = ${returnPublicId}
    AND r."state" IN ('requested', 'approved'))`
  const when = sql`EXISTS ${open} AND NOT EXISTS (SELECT 1 FROM "draft_orders" x
    WHERE x."return_id" = ${open})`
  const linked = await ctx.platform.atomic([
    auditStatement(
      ctx.platform.db,
      {
        actor: auditActorOf(ctx),
        action: "orders:write",
        entityType: "return",
        entityPublicId: returnPublicId,
        channelId: ctx.channel.id,
        after: { exchange: id },
        requestId: ctx.requestId,
      },
      ctx.now,
      when,
    ),
    sqlStatement(sql`UPDATE "draft_orders" SET "return_id" = ${open}
      WHERE "public_id" = ${id} AND ${when}`),
  ])
  if (!affected(linked, 1)) {
    await deleteDraftOrder(ctx, { id, version: 0 })
    throw new DraftOrderError("CONFLICT", "this return is closed or already has a replacement")
  }
  return { id }
}
