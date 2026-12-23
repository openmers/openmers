import type { SQL } from "drizzle-orm"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../catalog/products/types"
import type { StockCtx } from "../types"

/** Audit row of a write to a transfer or purchase order. */
export function orderAudit(ctx: StockCtx, publicId: string, after: unknown, when?: SQL) {
  return auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx),
      action: "stock:write",
      entityType: "stock_order",
      entityPublicId: publicId,
      channelId: ctx.channel.id,
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
    when,
  )
}
