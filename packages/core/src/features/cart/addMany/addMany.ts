import { sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import { assertLimit, assertQuantity, upsertLine, validateFor, writeLines } from "../lines/shared"
import { lineKey } from "../personalization/lineKey"
import { resolveSkus } from "../queries/resolveSkus"
import { type CartCtx, CartError, type CartErrorCode } from "../types"
import { type AddManyStatus, buildAddManyResult } from "./buildAddManyResult"
import type { QuickOrderRow } from "./parseQuickOrderCsv"

export type AddManyInput = {
  cartPublicId: string
  channelId: number
  /** `sku` holds the variant's public id when `by` says so. */
  rows: readonly QuickOrderRow[]
  by?: "sku" | "public_id"
  /** Cart version the caller saw; defaults to the one read. */
  version?: number
  /** Most pieces of one variant the cart may hold. */
  max?: number | null
}

export type AddManyLine = {
  sku: string
  quantity: number
  /** `rejected`: the sku resolved but the single-add rules refused it (`code` says why). */
  status: AddManyStatus | "rejected"
  code?: CartErrorCode
}

/**
 * Quick order: adds many sku rows with the same checks as `addLine` (quantity bounds, active
 * product, personalization, quantity cap on merge) in one conditional write. Rows that fail stay
 * out of the write and get their own result; nothing is written if the cart changed meanwhile.
 */
export async function addMany(
  ctx: CartCtx,
  input: AddManyInput,
): Promise<{ version: number; lines: AddManyLine[] }> {
  const [[cartRows = [], heldRows = []], lookup] = await Promise.all([
    ctx.platform.batch([
      sqlStatement(sql`SELECT "id", "version", "status" FROM "carts"
        WHERE "public_id" = ${input.cartPublicId}`),
      sqlStatement(sql`SELECT l."variant_id", sum(l."quantity") AS quantity FROM "cart_lines" l
        JOIN "carts" c ON c."id" = l."cart_id"
        WHERE c."public_id" = ${input.cartPublicId} GROUP BY l."variant_id"`),
    ]),
    resolveSkus(
      ctx.platform,
      input.channelId,
      input.rows.map((row) => row.sku),
      input.by,
    ),
  ])
  const c = cartRows[0]
  if (!c) throw new CartError("NOT_FOUND", "cart not found")
  const cart = { id: Number(c.id), version: Number(c.version) }
  if (c.status !== "active" || (input.version !== undefined && input.version !== cart.version)) {
    throw new CartError("CART_CHANGED", "cart changed")
  }
  const byId = new Map([...lookup.values()].flat().map((found) => [found.variantId, found]))
  const held = new Map(heldRows.map((r) => [Number(r.variant_id), Number(r.quantity)]))
  const stmts: AtomicStatement[] = []
  const lines: AddManyLine[] = []
  for (const { variantId, ...line } of buildAddManyResult(input.rows, lookup)) {
    const found = variantId === undefined ? undefined : byId.get(variantId)
    if (!found) {
      lines.push(line)
      continue
    }
    try {
      assertQuantity(line.quantity)
      const inCart = (held.get(found.variantId) ?? 0) + line.quantity
      assertLimit(inCart, input.max)
      // No personalization is sent: a variant that requires it is refused, as a bare add would be.
      const personalization = await validateFor(
        ctx,
        cart,
        { id: found.variantId, product: found.product, variant: found.variant },
        undefined,
      )
      stmts.push(
        upsertLine(cart, {
          variantId: found.variantId,
          quantity: line.quantity,
          personalization,
          lineKey: await lineKey(personalization),
          now: ctx.now,
        }),
      )
      held.set(found.variantId, inCart)
      lines.push(line)
    } catch (error) {
      if (!(error instanceof CartError)) throw error
      lines.push({ ...line, status: "rejected", code: error.code })
    }
  }
  if (stmts.length === 0) return { version: cart.version, lines }
  const { version } = await writeLines(ctx, cart, stmts)
  return { version, lines }
}
