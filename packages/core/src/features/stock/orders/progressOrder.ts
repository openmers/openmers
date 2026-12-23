import { stockLocations, stockOrders } from "@openmers/db"
import { eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, affected, sqlStatement } from "../../../platform"
import { originColumns } from "../levels/origin"
import { linkedLowStockConfig } from "../notify/lowStock"
import { assertCount, type StockCtx, StockError, type StockLine } from "../types"
import { canLeave, moveStatements } from "./moveStatements"
import { orderAudit } from "./orderAudit"
import { loadItems, loadOrder } from "./readOrder"
import { changedMeanwhile } from "./saveOrder"
import type { StockOrderStatus } from "./types"

type Ref = { id: string; version: number }
type Order = Awaited<ReturnType<typeof loadOrder>>

/** The order as it was read; every statement of a step hangs on it and the order row goes last. */
const unchanged = (order: Order, version: number): SQL =>
  sql`EXISTS (SELECT 1 FROM "stock_orders" x WHERE x."id" = ${order.id}
    AND x."version" = ${version} AND x."status" = ${order.status})`

async function finishStep(
  ctx: StockCtx,
  order: Order,
  input: Ref,
  step: { status: StockOrderStatus; stmts: AtomicStatement[]; after: object; extra?: SQL },
): Promise<void> {
  const { status } = step
  const done = status === "closed" || status === "cancelled"
  const current = unchanged(order, input.version)
  const stmts = [
    orderAudit(ctx, input.id, step.after, step.extra ? sql`${current} AND ${step.extra}` : current),
    ...step.stmts,
    ctx.platform.db
      .update(stockOrders)
      .set({
        status,
        version: input.version + 1,
        updatedAt: ctx.now,
        ...(order.status === "draft" && status === "open" ? { sentAt: ctx.now } : {}),
        ...(done ? { finishedAt: ctx.now } : {}),
      })
      .where(
        // units that left are the proof the step's own condition held, as it no longer does now
        sql`${stockOrders.id} = ${order.id} AND ${stockOrders.version} = ${input.version}
          AND ${stockOrders.status} = ${order.status}
          ${step.extra ? sql`AND EXISTS (SELECT 1 FROM "stock_movements" m WHERE m."stock_order_id" = ${order.id})` : sql``}`,
      )
      .toSQL(),
  ]
  if (affected(await ctx.platform.atomic(stmts), stmts.length - 1)) return
  const now = await loadOrder(ctx, input.id)
  if (step.extra && now.version === input.version) {
    throw new StockError("CONFLICT", "not enough free stock at the source")
  }
  throw changedMeanwhile()
}

const movesOf = (order: Order) =>
  order.kind === "transfer"
    ? ({ kind: "transfer", reason: null } as const)
    : ({ kind: "adjustment", reason: "received" } as const)

function origin(ctx: StockCtx, reason: string | null) {
  const { actorType, actorId } = originColumns(ctx, {})
  return { reason, actorType, actorId }
}

/** Draft to open: a transfer takes its units out of the source, a purchase is placed. */
export async function sendStockOrder(ctx: StockCtx, input: Ref): Promise<void> {
  const order = await loadOrder(ctx, input.id)
  if (order.status !== "draft") throw new StockError("CONFLICT", "only a draft can be sent")
  const { sourceLocationId } = order
  if (sourceLocationId === null) {
    return finishStep(ctx, order, input, { status: "open", stmts: [], after: { status: "open" } })
  }
  const lines = (await loadItems(ctx, order.id)).map((item) => ({
    variantId: item.variantId,
    locationId: sourceLocationId,
    quantity: item.quantity,
  }))
  const free = canLeave(lines)
  await finishStep(ctx, order, input, {
    status: "open",
    after: { status: "open" },
    extra: free,
    stmts: moveStatements(lines, {
      sign: -1,
      kind: "transfer",
      stockOrderId: order.id,
      origin: origin(ctx, null),
      guard: sql`${unchanged(order, input.version)} AND ${free}`,
      now: ctx.now,
      lowStock: await linkedLowStockConfig(ctx.platform.db, ctx.channel.id, ctx.now, [
        sourceLocationId,
      ]),
    }),
  })
}

export type ReceiveStockOrderInput = Ref & {
  items: { variantPublicId: string; received: number; rejected?: number }[]
}

/** Takes arrived units into the destination; the order closes once every line is accounted for. */
export async function receiveStockOrder(
  ctx: StockCtx,
  input: ReceiveStockOrderInput,
): Promise<{ status: StockOrderStatus }> {
  const order = await loadOrder(ctx, input.id)
  if (order.status !== "open") {
    throw new StockError("CONFLICT", "send the order before receiving it")
  }
  const [place] = await ctx.platform.db
    .select({ deletedAt: stockLocations.deletedAt })
    .from(stockLocations)
    .where(eq(stockLocations.id, order.locationId))
  if (place?.deletedAt !== null) throw new StockError("CONFLICT", "the destination was deleted")
  const items = await loadItems(ctx, order.id)
  const arrived = new Map<number, { received: number; rejected: number }>()
  for (const { variantPublicId, received, rejected = 0 } of input.items) {
    assertCount(received, "received quantity")
    assertCount(rejected, "rejected quantity")
    const item = items.find((row) => row.variantPublicId === variantPublicId)
    if (!item) throw new StockError("NOT_FOUND", "the variant is not on this order")
    if (arrived.has(item.id)) throw new StockError("INVALID_INPUT", "a variant is given twice")
    if (item.received + item.rejected + received + rejected > item.quantity) {
      throw new StockError("INVALID_INPUT", "more units than the order still expects")
    }
    arrived.set(item.id, { received, rejected })
  }
  const lines: StockLine[] = items.flatMap((item) => {
    const quantity = arrived.get(item.id)?.received ?? 0
    return quantity > 0
      ? [{ variantId: item.variantId, locationId: order.locationId, quantity }]
      : []
  })
  const moved = [...arrived].filter(([, row]) => row.received + row.rejected > 0)
  if (moved.length === 0) throw new StockError("INVALID_INPUT", "enter at least one arrived unit")
  const complete = items.every((item) => {
    const row = arrived.get(item.id)
    const now = (row?.received ?? 0) + (row?.rejected ?? 0)
    return item.received + item.rejected + now === item.quantity
  })
  const status = complete ? "closed" : "open"
  const guard = unchanged(order, input.version)
  const { kind, reason } = movesOf(order)
  const rows = JSON.stringify(moved.map(([id, row]) => [id, row.received, row.rejected]))
  const part = (index: number) => sql`(SELECT json_extract(j."value", ${`$[${index}]`})
    FROM json_each(${rows}) j WHERE json_extract(j."value", '$[0]') = "stock_order_items"."id")`
  await finishStep(ctx, order, input, {
    status,
    after: { received: input.items },
    stmts: [
      ...moveStatements(lines, {
        sign: 1,
        kind,
        stockOrderId: order.id,
        origin: origin(ctx, reason),
        guard,
        now: ctx.now,
      }),
      sqlStatement(sql`UPDATE "stock_order_items" SET "received" = "received" + ${part(1)},
          "rejected" = "rejected" + ${part(2)}
        WHERE "id" IN (SELECT json_extract("value", '$[0]') FROM json_each(${rows})) AND ${guard}`),
    ],
  })
  return { status }
}

/** Ends an open order although units are missing; what did not arrive is not stocked anywhere. */
export async function closeStockOrder(ctx: StockCtx, input: Ref): Promise<void> {
  const order = await loadOrder(ctx, input.id)
  if (order.status !== "open") throw new StockError("CONFLICT", "only an open order can be closed")
  await finishStep(ctx, order, input, {
    status: "closed",
    stmts: [],
    after: { status: "closed" },
  })
}

/** Calls the order off; units of a transfer that did not arrive go back to its source. */
export async function cancelStockOrder(ctx: StockCtx, input: Ref): Promise<void> {
  const order = await loadOrder(ctx, input.id)
  if (order.status !== "draft" && order.status !== "open") {
    throw new StockError("CONFLICT", "a finished order cannot be cancelled")
  }
  const { sourceLocationId } = order
  const back =
    order.status === "open" && sourceLocationId !== null
      ? (await loadItems(ctx, order.id)).flatMap((item) => {
          const quantity = item.quantity - item.received - item.rejected
          return quantity > 0
            ? [{ variantId: item.variantId, locationId: sourceLocationId, quantity }]
            : []
        })
      : []
  await finishStep(ctx, order, input, {
    status: "cancelled",
    after: { status: "cancelled" },
    stmts: moveStatements(back, {
      sign: 1,
      kind: "transfer",
      stockOrderId: order.id,
      origin: origin(ctx, null),
      guard: unchanged(order, input.version),
      now: ctx.now,
    }),
  })
}
