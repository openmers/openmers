import { orders, orderTags } from "@openmers/db"
import { sql } from "drizzle-orm"
import { chunked, inChunks, sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { allowAllScope, type CompiledScope, withScope } from "../../auth"
import { auditActorOf } from "../../customers/account/auditActor"
import { normalizeOrderTag, ORDER_TAG_LIMIT } from "./normalize"
import { type OrderTagCtx, OrderTagError } from "./types"

export const BULK_TAG_MAX_ORDERS = 100

export type BulkTagOrdersInput = {
  tag: string
  action: "add" | "remove"
  orderIds: string[]
  scope?: CompiledScope
}

/**
 * `changed`: tag really added/removed; `unchanged`: already in the requested state; `missing`:
 * unknown order, outside the channel or outside the record policy; `skipped`: on add, already at
 * `ORDER_TAG_LIMIT`.
 */
export type BulkTagOrdersResult = {
  changed: number
  unchanged: number
  missing: number
  skipped: number
}

type Row = { id: number; has: boolean; count: number }

/** Adds or removes one tag on up to 100 orders in one atomic batch with one audit row. */
export async function bulkTagOrders(
  ctx: OrderTagCtx,
  input: BulkTagOrdersInput,
): Promise<BulkTagOrdersResult> {
  const tag = normalizeOrderTag(input.tag)
  const ids = [...new Set(input.orderIds)]
  if (ids.length < 1 || ids.length > BULK_TAG_MAX_ORDERS) {
    throw new OrderTagError("INVALID_INPUT", `orderIds must hold 1..${BULK_TAG_MAX_ORDERS} orders`)
  }

  const rows = await inChunks(
    ids,
    async (chunk) => {
      const where = withScope(input.scope ?? allowAllScope(), {
        table: orders,
        where: sql`"orders"."channel_id" = ${ctx.channelId} AND "orders"."public_id" IN (${sql.join(
          chunk.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      }).where
      const [found = []] = await ctx.platform.batch([
        sqlStatement(sql`SELECT ${orders.id} AS "id",
          EXISTS (SELECT 1 FROM ${orderTags} t
            WHERE t."order_id" = ${orders.id} AND t."tag" = ${tag}) AS "has",
          (SELECT count(*) FROM ${orderTags} n WHERE n."order_id" = ${orders.id}) AS "count"
          FROM ${orders} WHERE ${where ?? sql`1 = 1`}`),
      ])
      return found.map(
        (r): Row => ({
          id: Number(r.id),
          has: Boolean(Number(r.has)),
          count: Number(r.count),
        }),
      )
    },
    { parallel: true },
  )

  const add = input.action === "add"
  const targets: number[] = []
  let unchanged = 0
  let skipped = 0
  for (const row of rows) {
    if (row.has === add) unchanged++
    else if (add && row.count >= ORDER_TAG_LIMIT) skipped++
    else targets.push(row.id)
  }
  const result = {
    changed: targets.length,
    unchanged,
    missing: ids.length - rows.length,
    skipped,
  }
  if (targets.length === 0) return result

  const writes = chunked(targets).map((chunk) => {
    const list = sql.join(
      chunk.map((id) => sql`${id}`),
      sql`, `,
    )
    // The limit guard repeats in SQL so a concurrent add cannot push an order past it.
    return sqlStatement(
      add
        ? sql`INSERT OR IGNORE INTO ${orderTags} ("order_id", "tag", "created_at")
            SELECT ${orders.id}, ${tag}, ${ctx.now} FROM ${orders}
              WHERE ${orders.id} IN (${list})
              AND (SELECT count(*) FROM ${orderTags} n
                WHERE n."order_id" = ${orders.id}) < ${ORDER_TAG_LIMIT}`
        : sql`DELETE FROM ${orderTags} WHERE "tag" = ${tag} AND "order_id" IN (${list})`,
    )
  })
  await ctx.platform.atomic([
    ...writes,
    auditStatement(
      ctx.platform.db,
      {
        actor: auditActorOf(ctx.actor),
        action: add ? "orders:tag.bulk_add" : "orders:tag.bulk_remove",
        entityType: "order_tag",
        entityPublicId: tag,
        channelId: ctx.channelId,
        after: { tag, ...result },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
  ])
  return result
}
