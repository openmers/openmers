import { sql } from "drizzle-orm"
import { channelAvailableSql, setSellableSql } from "../../../lib/setParts"
import { sqlStatement } from "../../../platform"
import { type CartState, cartGuard, writeLines } from "../lines/shared"
import { type CartCtx, CartError } from "../types"
import type { GiftChanges } from "./settleGifts"

/** Line key of a gift; 32 hex like every other line's, and the same for the same `source`. */
export async function giftKey(source: string): Promise<string> {
  const bytes = new TextEncoder().encode(`gift:${source}`)
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  return [...digest.subarray(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

/**
 * Puts earned gifts into the cart and takes the others out. One that is sold out is left out. False when
 * the cart changed meanwhile: the next look at it settles that.
 */
export async function writeGifts(
  ctx: CartCtx,
  cart: CartState & { channelId: number },
  { add, remove }: GiftChanges,
): Promise<boolean> {
  const v = sql`v."id"`
  const stock = sql`coalesce(v."base_variant_id", v."id")`
  const inserts = add.map(({ variantId, lineKey }) =>
    sqlStatement(sql`INSERT INTO "cart_lines" ("cart_id", "variant_id", "quantity", "custom_price",
        "line_key", "created_at", "updated_at")
      SELECT ${cart.id}, v."id", 1, 0, ${lineKey}, ${ctx.now}, ${ctx.now} FROM "product_variants" v
      WHERE v."id" = ${variantId} AND ${cartGuard(cart)} AND (NOT v."track_inventory" OR
        coalesce(${setSellableSql(v, cart.channelId, true)},
          ${channelAvailableSql(stock, cart.channelId, true)} / v."unit_factor")
        > coalesce((SELECT sum(l."quantity") FROM "cart_lines" l
            WHERE l."cart_id" = ${cart.id} AND l."variant_id" = v."id"), 0))
      ON CONFLICT ("cart_id", "variant_id", "line_key") DO NOTHING`),
  )
  const removed = sqlStatement(sql`DELETE FROM "cart_lines" WHERE ${cartGuard(cart)}
    AND "id" IN (SELECT "value" FROM json_each(${JSON.stringify(remove)}))`)
  try {
    await writeLines(ctx, cart, [...(remove.length > 0 ? [removed] : []), ...inserts])
    return true
  } catch (error) {
    if (error instanceof CartError && error.code === "CART_CHANGED") return false
    throw error
  }
}
