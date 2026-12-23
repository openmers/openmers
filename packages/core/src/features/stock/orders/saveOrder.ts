import {
  productVariants,
  stockLocations,
  stockOrderItems,
  stockOrders,
  suppliers,
} from "@openmers/db"
import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, affected, inChunks, sqlStatement } from "../../../platform"
import { newPublicId } from "../../ids"
import { assertCount, type StockCtx, StockError } from "../types"
import { orderAudit } from "./orderAudit"
import { loadOrder } from "./readOrder"
import { optionalText, STOCK_ORDER_MAX_ITEMS, type StockOrderKind } from "./types"

export type StockOrderDetails = {
  reference?: string | null
  note?: string | null
  carrier?: string | null
  trackingNumber?: string | null
  expectedAt?: number | null
}
export type StockOrderItemInput = {
  variantPublicId: string
  quantity: number
  /** Purchase orders: what the supplier asks per unit, in minor units of `currency`. */
  unitCost?: number | null
}
export type CreateStockOrderInput = StockOrderDetails & {
  kind: StockOrderKind
  /** Transfers: the warehouse the goods leave. */
  sourceLocationPublicId?: string
  /** Purchase orders. */
  supplierId?: string | null
  currency?: string
  locationPublicId: string
  items: StockOrderItemInput[]
}
export type UpdateStockOrderInput = StockOrderDetails & {
  id: string
  version: number
  /** Drafts only: replaces every line. */
  items?: StockOrderItemInput[]
}

function detailValues(input: StockOrderDetails) {
  const { expectedAt } = input
  if (expectedAt != null) assertCount(expectedAt, "expected date")
  const text = (value: string | null | undefined, what: string, max?: number) =>
    value === undefined ? undefined : optionalText(value, what, max)
  return {
    reference: text(input.reference, "reference"),
    note: text(input.note, "note", 1000),
    carrier: text(input.carrier, "carrier"),
    trackingNumber: text(input.trackingNumber, "tracking number"),
    expectedAt,
  }
}

async function locationId(ctx: StockCtx, publicId: string | undefined): Promise<number> {
  const [row] = await ctx.platform.db
    .select({ id: stockLocations.id })
    .from(stockLocations)
    .where(and(eq(stockLocations.publicId, publicId ?? ""), isNull(stockLocations.deletedAt)))
  if (!row) throw new StockError("NOT_FOUND", "location not found")
  return row.id
}

async function supplierId(ctx: StockCtx, publicId: string | null | undefined) {
  if (!publicId) return null
  const [row] = await ctx.platform.db
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(and(eq(suppliers.publicId, publicId), isNull(suppliers.deletedAt)))
  if (!row) throw new StockError("NOT_FOUND", "supplier not found")
  return row.id
}

/** Lines with internal ids; packs and sets carry no stock of their own, so they are refused. */
async function resolveItems(ctx: StockCtx, items: readonly StockOrderItemInput[]) {
  if (items.length === 0 || items.length > STOCK_ORDER_MAX_ITEMS) {
    throw new StockError("INVALID_INPUT", `add between 1 and ${STOCK_ORDER_MAX_ITEMS} variants`)
  }
  const wanted = items.map((item) => item.variantPublicId)
  if (new Set(wanted).size !== wanted.length) {
    throw new StockError("INVALID_INPUT", "a variant can be on the order once")
  }
  const rows = await inChunks(wanted, (chunk) =>
    ctx.platform.db
      .select({ id: productVariants.id, publicId: productVariants.publicId })
      .from(productVariants)
      .where(
        and(
          inArray(productVariants.publicId, chunk),
          isNull(productVariants.deletedAt),
          isNull(productVariants.baseVariantId),
          sql`NOT EXISTS (SELECT 1 FROM "variant_components" x
            WHERE x."variant_id" = ${productVariants.id})`,
        ),
      ),
  )
  const ids = new Map(rows.map((row) => [row.publicId, row.id]))
  return items.map(({ variantPublicId, quantity, unitCost }) => {
    const variantId = ids.get(variantPublicId)
    if (variantId === undefined) {
      throw new StockError(
        "INVALID_INPUT",
        `${variantPublicId} is not a variant with stock of its own`,
      )
    }
    assertCount(quantity, "quantity", 1)
    if (unitCost != null) assertCount(unitCost, "unit cost")
    return { variantId, quantity, unitCost: unitCost ?? null }
  })
}

type Resolved = Awaited<ReturnType<typeof resolveItems>>

/** Lines of the order `publicId`, written only while `guard` holds. */
function itemStatement(publicId: string, items: Resolved, guard: SQL): AtomicStatement {
  const rows = JSON.stringify(items.map((i) => [i.variantId, i.quantity, i.unitCost]))
  return sqlStatement(sql`INSERT INTO "stock_order_items"
      ("stock_order_id", "variant_id", "quantity", "unit_cost")
    SELECT (SELECT "id" FROM "stock_orders" WHERE "public_id" = ${publicId}),
      json_extract("value", '$[0]'), json_extract("value", '$[1]'), json_extract("value", '$[2]')
    FROM json_each(${rows}) WHERE ${guard}`)
}

/** A draft transfer or purchase order; no stock moves until it is sent or received. */
export async function createStockOrder(ctx: StockCtx, input: CreateStockOrderInput) {
  const p = ctx.platform
  const transfer = input.kind === "transfer"
  if (transfer && input.sourceLocationPublicId === input.locationPublicId) {
    throw new StockError("INVALID_INPUT", "choose two different locations")
  }
  const items = await resolveItems(ctx, input.items)
  const publicId = newPublicId("sto_")
  const row = {
    publicId,
    kind: input.kind,
    seq: sql`(SELECT coalesce(max("seq"), 0) + 1 FROM "stock_orders" WHERE "kind" = ${input.kind})`,
    sourceLocationId: transfer ? await locationId(ctx, input.sourceLocationPublicId) : null,
    supplierId: transfer ? null : await supplierId(ctx, input.supplierId),
    locationId: await locationId(ctx, input.locationPublicId),
    currency: transfer ? null : (input.currency ?? ctx.channel.defaultCurrency),
    ...detailValues(input),
    createdAt: ctx.now,
    updatedAt: ctx.now,
  }
  await p.atomic([
    p.db.insert(stockOrders).values(row).toSQL(),
    itemStatement(publicId, items, sql`1 = 1`),
    orderAudit(ctx, publicId, { created: input.kind, lines: items.length }),
  ])
  return { id: publicId }
}

/** Details of an order that is not finished; the lines only while it is a draft. */
export async function updateStockOrder(ctx: StockCtx, input: UpdateStockOrderInput) {
  const p = ctx.platform
  const order = await loadOrder(ctx, input.id)
  if (order.status !== "draft" && order.status !== "open") {
    throw new StockError("CONFLICT", "a finished order cannot be changed")
  }
  if (input.items && order.status !== "draft") {
    throw new StockError("CONFLICT", "lines can only be changed while the order is a draft")
  }
  const items = input.items && (await resolveItems(ctx, input.items))
  const current = sql`${stockOrders.publicId} = ${input.id}
    AND ${stockOrders.version} = ${input.version} AND ${stockOrders.status} = ${order.status}`
  const when = sql`EXISTS (SELECT 1 FROM ${stockOrders} WHERE ${current})`
  const stmts = [
    ...(items
      ? [
          p.db
            .delete(stockOrderItems)
            .where(sql`${stockOrderItems.stockOrderId} = ${order.id} AND ${when}`)
            .toSQL(),
          itemStatement(input.id, items, when),
        ]
      : []),
    orderAudit(ctx, input.id, { updated: true, lines: items?.length }, when),
    p.db
      .update(stockOrders)
      .set({ ...detailValues(input), version: input.version + 1, updatedAt: ctx.now })
      .where(current)
      .toSQL(),
  ]
  if (!affected(await p.atomic(stmts), stmts.length - 1)) throw changedMeanwhile()
}

export const changedMeanwhile = () =>
  new StockError("CONFLICT", "the order was changed by someone else")
