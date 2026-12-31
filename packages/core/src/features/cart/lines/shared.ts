import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, affected, sqlStatement } from "../../../platform"
import { ownedMedia } from "../../media"
import { CART_TTL_MS } from "../carts/carts"
import { effectiveDefinition } from "../personalization/schema"
import { validatePersonalization } from "../personalization/validate"
import { type CartCtx, CartError } from "../types"

export const MAX_LINE_QUANTITY = 9999

export function assertQuantity(quantity: number): void {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) {
    throw new CartError(
      "INVALID_INPUT",
      `quantity must be an integer between 1 and ${MAX_LINE_QUANTITY}`,
    )
  }
}

/** A shop's own limit per item; `inCart` is what the cart would hold of the variant. */
export function assertLimit(inCart: number, max: number | null | undefined): void {
  if (max != null && inCart > max) {
    const field = { key: "quantity", reason: "LIMIT" }
    throw new CartError("INVALID_INPUT", `at most ${max} of one item`, field)
  }
}

export type CartState = { id: number; version: number }
type LineState = { id: number; quantity: number; fixed: boolean }
type VariantState = { id: number; product: unknown; variant: unknown }

const json = (raw: unknown): unknown => {
  if (typeof raw !== "string") return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/**
 * One read round before writing: cart (`active`), variant and the variant's lines in the cart.
 * `sellable`: variant not deleted and product `active`; adding requires it, removing (or
 * decreasing) a line whose product was archived or deleted must still work.
 * `inChannel`: product and variant are listed in the cart's channel (same split as `sellable`).
 * A given `version` must equal the one read (the cart the caller saw); otherwise the read one is
 * used.
 */
export async function loadForWrite(
  ctx: CartCtx,
  input: { cartPublicId: string; variantPublicId: string; lineKey?: string; version?: number },
): Promise<{
  cart: CartState
  variant: VariantState
  line: LineState | null
  /** Pieces of the variant in the cart, over all its lines. */
  inCart: number
  sellable: boolean
  inChannel: boolean
}> {
  const p = ctx.platform
  const [cartRows = [], variantRows = [], lineRows = []] = await p.batch([
    sqlStatement(sql`SELECT "id", "version", "status" FROM "carts"
      WHERE "public_id" = ${input.cartPublicId}`),
    sqlStatement(sql`SELECT v."id", v."personalization" AS vp, p."personalization" AS pp,
        (v."deleted_at" IS NULL AND p."deleted_at" IS NULL AND p."status" = 'active') AS sellable,
        (EXISTS (SELECT 1 FROM "product_channels" pc JOIN "carts" k ON k."channel_id" = pc."channel_id"
            WHERE pc."product_id" = p."id" AND k."public_id" = ${input.cartPublicId})
          AND EXISTS (SELECT 1 FROM "variant_channels" vc JOIN "carts" k ON k."channel_id" = vc."channel_id"
            WHERE vc."variant_id" = v."id" AND k."public_id" = ${input.cartPublicId})) AS in_channel
      FROM "product_variants" v JOIN "products" p ON p."id" = v."product_id"
      WHERE v."public_id" = ${input.variantPublicId}`),
    sqlStatement(sql`SELECT l."id", l."quantity", l."line_key", l."custom_price" FROM "cart_lines" l
      JOIN "carts" c ON c."id" = l."cart_id" JOIN "product_variants" v ON v."id" = l."variant_id"
      WHERE c."public_id" = ${input.cartPublicId} AND v."public_id" = ${input.variantPublicId}`),
  ])
  const c = cartRows[0]
  if (!c) throw new CartError("NOT_FOUND", "cart not found")
  const cart = { id: Number(c.id), version: Number(c.version) }
  if (c.status !== "active" || (input.version !== undefined && input.version !== cart.version)) {
    throw new CartError("CART_CHANGED", "cart changed")
  }
  const v = variantRows[0]
  if (!v) throw new CartError("NOT_FOUND", "variant not found")
  const l = lineRows.find((r) => String(r.line_key) === (input.lineKey ?? ""))
  return {
    cart,
    variant: { id: Number(v.id), product: json(v.pp), variant: json(v.vp) },
    line: l
      ? { id: Number(l.id), quantity: Number(l.quantity), fixed: l.custom_price !== null }
      : null,
    inCart: lineRows.reduce((n, r) => n + Number(r.quantity), 0),
    sellable: Number(v.sellable) === 1,
    inChannel: Number(v.in_channel) === 1,
  }
}

/**
 * Validates personalization. Image fields need a second read (`ownedMedia`): does the `media`
 * row exist, is it `ready`, is this cart its owner. Another cart's image is rejected as missing.
 */
export async function validateFor(ctx: CartCtx, cart: CartState, v: VariantState, input: unknown) {
  const def = effectiveDefinition(v.product, v.variant)
  const ids =
    def && input && typeof input === "object"
      ? def.fields
          .filter((f) => f.type === "image")
          .map((f) => (input as Record<string, unknown>)[f.key])
          .filter((x): x is string => typeof x === "string" && x.trim() !== "")
          .map((x) => x.trim())
      : []
  const media = await ownedMedia(ctx.platform, { kind: "cart", id: cart.id }, ids)
  return validatePersonalization(def, input, (id) => media.get(id))
}

/** Cart still at the version read and `active`: every line write is bound to this. */
export const cartGuard = (cart: CartState): SQL =>
  sql`EXISTS (SELECT 1 FROM "carts" WHERE "id" = ${cart.id} AND "version" = ${cart.version}
    AND "status" = 'active')`

/**
 * Last statement: `version + 1` and a fresh `expires_at` (a cart in use is not abandoned); placed
 * last because line statements check the same version.
 */
export function bumpVersion(cart: CartState, now: number): AtomicStatement {
  return sqlStatement(sql`UPDATE "carts" SET "version" = "version" + 1, "updated_at" = ${now},
      "expires_at" = ${now + CART_TTL_MS}
    WHERE "id" = ${cart.id} AND "version" = ${cart.version} AND "status" = 'active'`)
}

/** Single `atomic()`; if the last statement (version bump) missed, nothing was written. */
export async function writeLines(
  ctx: CartCtx,
  cart: CartState,
  stmts: AtomicStatement[],
): Promise<{ version: number }> {
  const all = [...stmts, bumpVersion(cart, ctx.now)]
  const result = await ctx.platform.atomic(all)
  if (!affected(result, all.length - 1)) throw new CartError("CART_CHANGED", "cart changed")
  return { version: cart.version + 1 }
}

/** `ON CONFLICT(cart_id, variant_id, line_key) DO UPDATE`: the same line adds quantity, capped. */
export function upsertLine(
  cart: CartState,
  row: {
    variantId: number
    quantity: number | SQL
    personalization: unknown
    customFields?: unknown
    lineKey: string
    now: number
  },
  extra: SQL = sql`1 = 1`,
): AtomicStatement {
  const personalization = row.personalization ? JSON.stringify(row.personalization) : null
  const custom = row.customFields ? JSON.stringify(row.customFields) : null
  return sqlStatement(sql`INSERT INTO "cart_lines" ("cart_id", "variant_id", "quantity",
      "custom_fields", "personalization", "line_key", "created_at", "updated_at")
    SELECT ${cart.id}, ${row.variantId}, ${row.quantity}, ${custom}, ${personalization},
      ${row.lineKey}, ${row.now}, ${row.now}
    WHERE ${cartGuard(cart)} AND ${extra}
    ON CONFLICT ("cart_id", "variant_id", "line_key") DO UPDATE SET
      "quantity" = min("quantity" + excluded."quantity", ${MAX_LINE_QUANTITY}),
      "custom_fields" = coalesce(excluded."custom_fields", "custom_fields"),
      "updated_at" = excluded."updated_at"`)
}
