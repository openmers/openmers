import { orders, orderTags } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import {
  type AtomicStatement,
  affected,
  guardedInsertStatement,
  sqlStatement,
} from "../../../platform"
import { auditStatement } from "../../audit"
import { allowAllScope, type CompiledScope, withScope } from "../../auth"
import { auditActorOf } from "../../customers/account/auditActor"
import { normalizeOrderTag, ORDER_TAG_LIMIT } from "./normalize"
import { hasOrderTag } from "./read"
import { type OrderTagCtx, OrderTagError } from "./types"

type Scope = { orderPublicId: string; scope?: CompiledScope }

function audit(
  ctx: OrderTagCtx,
  action: string,
  orderPublicId: string,
  after: Record<string, unknown>,
  when?: SQL,
): AtomicStatement {
  return auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action,
      entityType: "order_tag",
      entityPublicId: orderPublicId,
      channelId: ctx.channelId,
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
    when,
  )
}

/** Internal id of the order; an unknown, out-of-channel or out-of-scope order is `NOT_FOUND`. */
async function resolveOrderId(
  ctx: OrderTagCtx,
  input: { orderPublicId: string; scope?: CompiledScope },
): Promise<number> {
  const where = withScope(input.scope ?? allowAllScope(), {
    table: orders,
    where: sql`"orders"."public_id" = ${input.orderPublicId} AND "orders"."channel_id" = ${ctx.channelId}`,
  }).where
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "orders"."id" FROM "orders" WHERE ${where ?? sql`1 = 1`}`),
  ])
  const row = rows[0]
  if (!row) throw new OrderTagError("NOT_FOUND", "order not found")
  return Number(row.id)
}

export type AddOrderTagInput = Scope & { tag: string }

/** Idempotent add; audits only a real insert. Rejects a 21st tag with `LIMIT_EXCEEDED`. */
export async function addOrderTag(
  ctx: OrderTagCtx,
  input: AddOrderTagInput,
): Promise<{ added: boolean }> {
  const orderId = await resolveOrderId(ctx, input)
  const tag = normalizeOrderTag(input.tag)
  if (await hasOrderTag(ctx.platform, orderId, tag)) return { added: false }
  const guard = sql`(SELECT count(*) FROM ${orderTags}
    WHERE ${orderTags.orderId} = ${orderId}) < ${ORDER_TAG_LIMIT}
    AND NOT EXISTS (SELECT 1 FROM ${orderTags}
      WHERE ${orderTags.orderId} = ${orderId} AND ${orderTags.tag} = ${tag})`
  const result = await ctx.platform.atomic([
    audit(ctx, "orders:tag.add", input.orderPublicId, { tag }, guard),
    guardedInsertStatement(orderTags, { orderId, tag, createdAt: ctx.now }, guard),
  ])
  if (affected(result, 1)) return { added: true }
  if (await hasOrderTag(ctx.platform, orderId, tag)) return { added: false }
  throw new OrderTagError("LIMIT_EXCEEDED", `an order may have at most ${ORDER_TAG_LIMIT} tags`)
}

export type RemoveOrderTagInput = Scope & { tag: string }

/** Idempotent remove; audits only a real delete. */
export async function removeOrderTag(
  ctx: OrderTagCtx,
  input: RemoveOrderTagInput,
): Promise<{ removed: boolean }> {
  const orderId = await resolveOrderId(ctx, input)
  const tag = normalizeOrderTag(input.tag)
  if (!(await hasOrderTag(ctx.platform, orderId, tag))) return { removed: false }
  await ctx.platform.atomic([
    sqlStatement(sql`DELETE FROM ${orderTags}
      WHERE "order_id" = ${orderId} AND "tag" = ${tag}`),
    audit(ctx, "orders:tag.remove", input.orderPublicId, { tag }),
  ])
  return { removed: true }
}
