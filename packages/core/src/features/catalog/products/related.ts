import { productRelated, products } from "@openmers/db"
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm"
import type { AtomicStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { CATALOG_LISTINGS } from "../../cache"
import { auditActorOf, type CatalogCtx, CatalogError } from "./types"

export const MAX_RELATED_PRODUCTS = 12

export type SetRelatedProductsInput = {
  publicId: string
  relatedProductIds: readonly string[]
}

/** Product ids linked as related (cross-sell), in display order; archived or deleted targets are skipped. */
export async function getRelatedProducts(
  ctx: Pick<CatalogCtx, "platform">,
  publicId: string,
): Promise<string[] | null> {
  const db = ctx.platform.db
  const source = (
    await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.publicId, publicId), isNull(products.deletedAt)))
      .limit(1)
  )[0]
  if (!source) return null
  const rows = await db
    .select({ publicId: products.publicId })
    .from(productRelated)
    .innerJoin(products, eq(products.id, productRelated.relatedProductId))
    .where(
      and(
        eq(productRelated.productId, source.id),
        isNull(products.deletedAt),
        sql`${products.status} <> 'archived'`,
      ),
    )
    .orderBy(asc(productRelated.position), asc(productRelated.relatedProductId))
  return rows.map((row) => row.publicId)
}

/**
 * Replaces the related (cross-sell) products of one product. The input is ordered and unique;
 * missing or archived targets are ignored and self links are refused.
 */
export async function setRelatedProducts(
  ctx: CatalogCtx,
  input: SetRelatedProductsInput,
): Promise<{ publicId: string; relatedProductIds: string[] }> {
  const p = ctx.platform
  const publicId = input.publicId.trim()
  const ids = input.relatedProductIds.map((id) => id.trim())
  if (ids.some((id) => id.length === 0)) {
    throw new CatalogError("INVALID_INPUT", "related product id cannot be empty")
  }
  if (ids.length > MAX_RELATED_PRODUCTS) {
    throw new CatalogError("INVALID_INPUT", `at most ${MAX_RELATED_PRODUCTS} related products`)
  }
  if (new Set(ids).size !== ids.length) {
    throw new CatalogError("INVALID_INPUT", "duplicate related product id")
  }
  if (ids.includes(publicId)) {
    throw new CatalogError("INVALID_INPUT", "a product cannot be related to itself")
  }
  const source = (
    await p.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.publicId, publicId), isNull(products.deletedAt)))
      .limit(1)
  )[0]
  if (!source) throw new CatalogError("NOT_FOUND", "product not found")
  const targets =
    ids.length === 0
      ? []
      : await p.db
          .select({ id: products.id, publicId: products.publicId })
          .from(products)
          .where(
            and(
              inArray(products.publicId, ids),
              isNull(products.deletedAt),
              sql`${products.status} <> 'archived'`,
            ),
          )
  const byPublicId = new Map(targets.map((row) => [row.publicId, row.id]))
  const kept = ids.flatMap((id) => {
    const targetId = byPublicId.get(id)
    return targetId === undefined ? [] : [{ publicId: id, id: targetId }]
  })
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "products:write",
        entityType: "product",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, relatedProductIds: kept.map((row) => row.publicId) },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    p.db.delete(productRelated).where(eq(productRelated.productId, source.id)).toSQL(),
    ...kept.map((target, position) =>
      p.db
        .insert(productRelated)
        .values({
          productId: source.id,
          relatedProductId: target.id,
          position,
        })
        .toSQL(),
    ),
  ]
  await p.atomic(stmts)
  await p.purge([CATALOG_LISTINGS])
  return { publicId, relatedProductIds: kept.map((row) => row.publicId) }
}
