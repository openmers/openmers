import { carts, draftOrders } from "@openmers/db"
import { eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, affected, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { CART_TTL_MS } from "../cart"
import { auditActorOf } from "../catalog/products/types"
import { newPublicId } from "../ids"
import { customItemVariant } from "./customItem"
import { receivedReturn, replacesReceived } from "./receivedReturn"
import {
  DRAFT_ORDER_MAX_LINES,
  type DraftLineInput,
  type DraftOrderCtx,
  DraftOrderError,
  type DraftOrderInput,
} from "./types"

const invalid = (message: string) => new DraftOrderError("INVALID_INPUT", message)

function randomKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("")
}

async function lineRows(ctx: DraftOrderCtx, lines: readonly DraftLineInput[]) {
  if (lines.length === 0 || lines.length > DRAFT_ORDER_MAX_LINES) {
    throw invalid(`add between 1 and ${DRAFT_ORDER_MAX_LINES} items`)
  }
  const seen = new Set<number>()
  const rows: [
    variantId: number,
    quantity: number,
    price: number | null,
    name: string | null,
    key: string,
  ][] = []
  for (const line of lines) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 9999) {
      throw invalid("quantity must be between 1 and 9999")
    }
    const { unitPrice } = line
    if (unitPrice !== null && (!Number.isSafeInteger(unitPrice) || unitPrice < 0)) {
      throw invalid("price must be zero or more")
    }
    if (line.variantId === null) {
      if (unitPrice === null) throw invalid("an item outside the catalog needs a price")
      const name = line.name?.trim()
      if (!name || name.length > 200) throw invalid("an item needs a name of up to 200 characters")
      const variantId = await customItemVariant(ctx, line.physical ?? true)
      rows.push([variantId, line.quantity, unitPrice, name, randomKey()])
      continue
    }
    if (seen.has(line.variantId)) throw invalid("a variant can be on the order once")
    seen.add(line.variantId)
    rows.push([line.variantId, line.quantity, unitPrice, null, ""])
  }
  return JSON.stringify(rows)
}

function draftJson(input: DraftOrderInput): string {
  const { discount, shippingAmount } = input
  if (discount) {
    const max = discount.kind === "percent" ? 10_000 : Number.MAX_SAFE_INTEGER
    if (!Number.isSafeInteger(discount.value) || discount.value < 0 || discount.value > max) {
      throw invalid("the discount is out of range")
    }
  }
  if (shippingAmount !== null && (!Number.isSafeInteger(shippingAmount) || shippingAmount < 0)) {
    throw invalid("the delivery fee must be zero or more")
  }
  return JSON.stringify({ discount: discount ?? null, shippingAmount })
}

const json = (value: unknown) => (value === null ? null : JSON.stringify(value))

const lineStatement = (rows: string, cartId: SQL, now: number, when: SQL): AtomicStatement =>
  sqlStatement(sql`INSERT INTO "cart_lines" ("cart_id", "variant_id", "quantity", "custom_price",
      "custom_name", "line_key", "created_at", "updated_at")
    SELECT ${cartId}, json_extract("value", '$[0]'), json_extract("value", '$[1]'),
      json_extract("value", '$[2]'), json_extract("value", '$[3]'), json_extract("value", '$[4]'),
      ${now}, ${now}
    FROM json_each(${rows}) WHERE ${when}`)

const audit = (ctx: DraftOrderCtx, publicId: string, after: unknown, when?: SQL) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx),
      action: "orders:draft",
      entityType: "draft_order",
      entityPublicId: publicId,
      channelId: ctx.channel.id,
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
    when,
  )

/** Starts a draft order; it has a cart of its own that no shopper's visit picks up. */
export async function createDraftOrder(ctx: DraftOrderCtx, input: DraftOrderInput) {
  const rows = await lineRows(ctx, input.lines)
  const draft = draftJson(input)
  const publicId = newPublicId("drf_")
  const cart = newPublicId("cart_")
  const cartId = sql`(SELECT "id" FROM "carts" WHERE "public_id" = ${cart})`
  await ctx.platform.atomic([
    sqlStatement(sql`INSERT INTO "carts" ("public_id", "channel_id", "customer_id", "currency",
        "shipping_address", "billing_address", "shipping_method_id", "coupon_codes", "email", "draft",
        "expires_at", "created_at", "updated_at")
      VALUES (${cart}, ${ctx.channel.id}, ${input.customerId}, ${input.currency},
        ${json(input.shippingAddress)}, ${json(input.billingAddress)}, ${input.shippingMethodId}, '[]',
        ${input.email}, ${draft}, ${ctx.now + CART_TTL_MS}, ${ctx.now}, ${ctx.now})`),
    lineStatement(rows, cartId, ctx.now, sql`1 = 1`),
    ctx.platform.db
      .insert(draftOrders)
      .values({
        publicId,
        channelId: ctx.channel.id,
        seq: sql`(SELECT coalesce(max("seq"), 0) + 1 FROM "draft_orders")`,
        cartId,
        note: input.note,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      })
      .toSQL(),
    audit(ctx, publicId, { created: true, lines: input.lines.length }),
  ])
  return { id: publicId }
}

type Ref = { id: string; version: number }

/** The draft's cart as the caller saw it, not yet ordered and with no payment under way. */
async function openCart(ctx: DraftOrderCtx, ref: Ref) {
  const [row] = await ctx.platform.db
    .select({ cartId: draftOrders.cartId, status: carts.status, version: carts.version })
    .from(draftOrders)
    .innerJoin(carts, eq(carts.id, draftOrders.cartId))
    .where(eq(draftOrders.publicId, ref.id))
  if (!row) throw new DraftOrderError("NOT_FOUND", "draft order not found")
  if (row.status !== "active")
    throw new DraftOrderError("CONFLICT", "this draft is already ordered")
  const current = sql`"id" = ${row.cartId} AND "version" = ${ref.version} AND "status" = 'active'
    AND NOT EXISTS (SELECT 1 FROM "checkout_reservations" r WHERE r."cart_id" = ${row.cartId}
      AND r."status" IN ('active', 'payment_pending', 'settled'))`
  return { ...row, current, when: sql`EXISTS (SELECT 1 FROM "carts" WHERE ${current})` }
}

const changed = () =>
  new DraftOrderError(
    "CONFLICT",
    "the draft was changed meanwhile, or the customer is paying it right now",
  )

export async function updateDraftOrder(ctx: DraftOrderCtx, input: DraftOrderInput & Ref) {
  const { cartId, current, when } = await openCart(ctx, input)
  const rows = await lineRows(ctx, input.lines)
  const stmts = [
    sqlStatement(sql`DELETE FROM "cart_lines" WHERE "cart_id" = ${cartId} AND ${when}`),
    lineStatement(rows, sql`${cartId}`, ctx.now, when),
    sqlStatement(sql`UPDATE "draft_orders" SET "note" = ${input.note}, "updated_at" = ${ctx.now}
      WHERE "public_id" = ${input.id} AND ${when}`),
    audit(ctx, input.id, { updated: true, lines: input.lines.length }, when),
    sqlStatement(sql`UPDATE "carts" SET "customer_id" = ${input.customerId}, "email" = ${input.email},
        "shipping_address" = ${json(input.shippingAddress)},
        "billing_address" = ${json(input.billingAddress)},
        "shipping_method_id" = ${input.shippingMethodId}, "draft" = ${draftJson(input)},
        "version" = "version" + 1, "updated_at" = ${ctx.now}
      WHERE ${current}`),
  ]
  if (!affected(await ctx.platform.atomic(stmts), stmts.length - 1)) throw changed()
}

/** Deletes a draft that did not become an order; its payment link stops working. */
export async function deleteDraftOrder(ctx: DraftOrderCtx, ref: Ref): Promise<void> {
  const open = await openCart(ctx, ref)
  const { cartId } = open
  if (await replacesReceived(ctx.platform, ref.id)) {
    throw new DraftOrderError(
      "CONFLICT",
      "the returned goods are already here and were not refunded; order this replacement instead",
    )
  }
  const current = sql`${open.current} AND NOT ${receivedReturn(sql`d."cart_id" = ${cartId}`)}`
  const when = sql`EXISTS (SELECT 1 FROM "carts" WHERE ${current})`
  const stmts = [
    audit(ctx, ref.id, { deleted: true }, when),
    sqlStatement(sql`DELETE FROM "draft_orders" WHERE "public_id" = ${ref.id} AND ${when}`),
    sqlStatement(sql`DELETE FROM "cart_lines" WHERE "cart_id" = ${cartId} AND ${when}`),
    sqlStatement(sql`DELETE FROM "carts" WHERE ${current}`),
  ]
  if (!affected(await ctx.platform.atomic(stmts), stmts.length - 1)) throw changed()
}

/** Fixes the shop's prices on lines saved without one, so the customer pays what the shop saw. */
export async function agreeDraftPrices(
  ctx: Pick<DraftOrderCtx, "platform">,
  cartPublicId: string,
  prices: readonly { lineId: number; unitPrice: number }[],
): Promise<void> {
  if (prices.length === 0) return
  const rows = JSON.stringify(prices.map((price) => [price.lineId, price.unitPrice]))
  await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "cart_lines" SET "custom_price" = (SELECT json_extract(j."value", '$[1]')
        FROM json_each(${rows}) j WHERE json_extract(j."value", '$[0]') = "cart_lines"."id")
      WHERE "custom_price" IS NULL
        AND "id" IN (SELECT json_extract("value", '$[0]') FROM json_each(${rows}))
        AND "cart_id" = (SELECT "id" FROM "carts" WHERE "public_id" = ${cartPublicId})`),
  ])
}
