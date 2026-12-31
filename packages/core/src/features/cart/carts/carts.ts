import { sql } from "drizzle-orm"
import { affected, type Platform, sqlStatement } from "../../../platform"
import { newPublicId } from "../../ids"
import type { CartAddress, CartTip } from "../queries/cartData"
import { type CartCtx, CartError } from "../types"

/** Abandoned carts expire after this (the cleanup job reads `carts_expires_idx`). */
export const CART_TTL_MS = 30 * 86_400_000

export type CreateCartInput = { channelId: number; currency: string; customerId?: number | null }

/** New empty `active` cart; returns its public id. */
export async function createCart(ctx: CartCtx, input: CreateCartInput): Promise<string> {
  const publicId = newPublicId("cart_")
  await ctx.platform.atomic([
    sqlStatement(sql`INSERT INTO "carts" ("public_id", "channel_id", "customer_id", "currency",
        "coupon_codes", "expires_at", "created_at", "updated_at")
      VALUES (${publicId}, ${input.channelId}, ${input.customerId ?? null}, ${input.currency}, '[]',
        ${ctx.now + CART_TTL_MS}, ${ctx.now}, ${ctx.now})`),
  ])
  return publicId
}

/** The customer's newest `active` cart in the channel (`carts_customer_status_idx`). */
export async function findCustomerCart(
  p: Pick<Platform, "batch">,
  input: { customerId: number; channelId: number },
): Promise<string | null> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "public_id" FROM "carts" WHERE "customer_id" = ${input.customerId}
      AND "status" = 'active' AND "draft" IS NULL AND "channel_id" = ${input.channelId} ORDER BY "id" DESC LIMIT 1`),
  ])
  return rows[0] ? String(rows[0].public_id) : null
}

/** Binds a guest cart (no customer yet) to a customer on sign-in; `false` if it was not a guest cart. */
export async function adoptCart(
  ctx: CartCtx,
  input: { cartPublicId: string; customerId: number },
): Promise<boolean> {
  const result = await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "carts" SET "customer_id" = ${input.customerId},
        "version" = "version" + 1, "updated_at" = ${ctx.now}, "expires_at" = ${ctx.now + CART_TTL_MS}
      WHERE "public_id" = ${input.cartPublicId} AND "customer_id" IS NULL AND "status" = 'active'`),
  ])
  return affected(result, 0)
}

/**
 * Sign-in with something in the guest cart: that cart becomes the customer's, and what their earlier
 * cart held is added to it. For a line in both, the guest quantity stays: it is the latest choice.
 * `false` (nothing changed) when either cart has moved on or the two have different currencies.
 */
export async function mergeIntoGuestCart(
  ctx: CartCtx,
  input: { guestPublicId: string; earlierPublicId: string; customerId: number },
): Promise<boolean> {
  const { guestPublicId, earlierPublicId, customerId } = input
  const guest = sql`(SELECT "id" FROM "carts" WHERE "public_id" = ${guestPublicId})`
  const earlier = sql`(SELECT "id" FROM "carts" WHERE "public_id" = ${earlierPublicId})`
  const both = sql`EXISTS (SELECT 1 FROM "carts" g JOIN "carts" e ON e."public_id" = ${earlierPublicId}
    WHERE g."public_id" = ${guestPublicId} AND g."customer_id" IS NULL AND g."status" = 'active'
      AND e."customer_id" = ${customerId} AND e."status" = 'active'
      AND (e."currency" = g."currency"
        OR NOT EXISTS (SELECT 1 FROM "cart_lines" l WHERE l."cart_id" = e."id")))`
  const result = await ctx.platform.atomic([
    sqlStatement(sql`INSERT INTO "cart_lines" ("cart_id", "variant_id", "quantity", "custom_fields",
        "personalization", "line_key", "created_at", "updated_at")
      SELECT ${guest}, "variant_id", "quantity", "custom_fields", "personalization", "line_key",
        "created_at", ${ctx.now}
      FROM "cart_lines" WHERE "cart_id" = ${earlier} AND "custom_price" IS NULL AND ${both}
      ON CONFLICT ("cart_id", "variant_id", "line_key") DO NOTHING`),
    // uploaded personalization images follow their lines
    sqlStatement(sql`UPDATE "media" SET "owner_id" = ${guest}
      WHERE "owner_kind" = 'cart' AND "owner_id" = ${earlier} AND ${both}`),
    sqlStatement(sql`UPDATE "carts" SET "customer_id" = ${customerId},
        "version" = "version" + 1, "updated_at" = ${ctx.now}, "expires_at" = ${ctx.now + CART_TTL_MS}
      WHERE "public_id" = ${guestPublicId} AND ${both}`),
    // last: the guest cart is no longer a guest's, so this checks the write above instead
    sqlStatement(sql`UPDATE "carts" SET "status" = 'closed', "version" = "version" + 1,
        "updated_at" = ${ctx.now}
      WHERE "public_id" = ${earlierPublicId} AND "status" = 'active'
        AND EXISTS (SELECT 1 FROM "carts" g WHERE g."public_id" = ${guestPublicId}
          AND g."customer_id" = ${customerId} AND g."updated_at" = ${ctx.now})`),
  ])
  return affected(result, 2)
}

/** Closes an `active` cart whose checkout is as good as an order (it only waits for a transfer). */
export async function closeCart(ctx: CartCtx, input: { cartPublicId: string }): Promise<void> {
  await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "carts" SET "status" = 'closed', "version" = "version" + 1,
        "updated_at" = ${ctx.now}
      WHERE "public_id" = ${input.cartPublicId} AND "status" = 'active'`),
  ])
}

/**
 * An empty cart follows the visitor's market on its own; one with lines changes currency only when
 * the shopper picks a market (`withLines`), never as a side effect of opening a page.
 */
export async function setCartCurrency(
  ctx: CartCtx,
  input: { cartPublicId: string; currency: string; withLines?: boolean },
): Promise<boolean> {
  const empty = sql`NOT EXISTS (SELECT 1 FROM "cart_lines" WHERE "cart_lines"."cart_id" = "carts"."id")`
  const result = await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "carts" SET "currency" = ${input.currency},
        "version" = "version" + 1, "updated_at" = ${ctx.now}, "expires_at" = ${ctx.now + CART_TTL_MS}
      WHERE "public_id" = ${input.cartPublicId} AND "status" = 'active'
        AND "currency" <> ${input.currency}
        AND ${input.withLines ? sql`TRUE` : empty}`),
  ])
  return affected(result, 0)
}

export type CartPatch = {
  couponCodes?: string[]
  shippingMethodId?: number | null
  shippingAddress?: CartAddress | null
  billingAddress?: CartAddress | null
  email?: string | null
  tip?: CartTip | null
}

const json = (v: unknown) => (v === null ? null : JSON.stringify(v))

/**
 * Cart header fields (coupons, shipping method, addresses, email) in one conditional write bound
 * to the `version` the caller saw (read once when omitted). `CART_CHANGED` if it moved.
 */
export async function updateCart(
  ctx: CartCtx,
  input: { cartPublicId: string; version?: number; patch: CartPatch },
): Promise<{ version: number }> {
  let version = input.version
  if (version === undefined) {
    const [rows = []] = await ctx.platform.batch([
      sqlStatement(sql`SELECT "version" FROM "carts" WHERE "public_id" = ${input.cartPublicId}`),
    ])
    if (!rows[0]) throw new CartError("NOT_FOUND", "cart not found")
    version = Number(rows[0].version)
  }
  const { patch } = input
  const sets = [
    patch.couponCodes !== undefined && sql`"coupon_codes" = ${JSON.stringify(patch.couponCodes)}`,
    patch.shippingMethodId !== undefined && sql`"shipping_method_id" = ${patch.shippingMethodId}`,
    patch.shippingAddress !== undefined && sql`"shipping_address" = ${json(patch.shippingAddress)}`,
    patch.billingAddress !== undefined && sql`"billing_address" = ${json(patch.billingAddress)}`,
    patch.tip !== undefined && sql`"tip" = ${json(patch.tip)}`,
    patch.email !== undefined && sql`"email" = ${patch.email}`,
  ].filter((s) => s !== false)
  const result = await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "carts" SET ${sql.join(
      [
        ...sets,
        sql`"version" = "version" + 1`,
        sql`"updated_at" = ${ctx.now}`,
        sql`"expires_at" = ${ctx.now + CART_TTL_MS}`,
      ],
      sql`, `,
    )} WHERE "public_id" = ${input.cartPublicId} AND "version" = ${version}
      AND "status" = 'active'`),
  ])
  if (!affected(result, 0)) throw new CartError("CART_CHANGED", "cart changed")
  return { version: version + 1 }
}
