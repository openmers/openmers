import { collectionVariants, productVariants } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import type { AtomicStatement } from "../../../platform"
import { audit, collectionRow } from "./membership"
import {
  collectionExistsGuard,
  mapCollectionWriteError,
  orderedMembers,
  purgeCatalogListings,
  reindexStatements,
  resolveAssignableProductIds,
} from "./statements"
import { type CollectionAdminCtx, CollectionError } from "./types"

export type ReorderCollectionProductsInput = {
  publicId: string
  productPublicId: string
  /** 0-based target index in the collection order; past the end means last. */
  position: number
}

/**
 * Moves one member product to `position` and renumbers the order 0..n-1. Only products whose position
 * changes are written and reindexed (the storefront reads the copy in `catalog_index_collections`).
 */
export async function reorderCollectionProducts(
  ctx: CollectionAdminCtx,
  input: ReorderCollectionProductsInput,
): Promise<{ publicId: string; productPublicIds: string[] }> {
  if (!Number.isInteger(input.position) || input.position < 0) {
    throw new CollectionError("INVALID_INPUT", "position must be a non-negative integer")
  }
  const p = ctx.platform
  const row = await collectionRow(ctx, input.publicId)
  const [productId] = await resolveAssignableProductIds(
    p.db,
    [input.productPublicId],
    ctx.channel.id,
  )
  const order = await orderedMembers(p.db, row.id)
  const from = order.findIndex((member) => member.productId === productId)
  const moved = order[from]
  if (!moved) throw new CollectionError("INVALID_INPUT", "product is not in this collection")
  order.splice(from, 1)
  order.splice(Math.min(input.position, order.length), 0, moved)
  const changed = order
    .map((member, index) => ({ ...member, next: index }))
    .filter((member) => Number(member.position) !== member.next)

  const guard = collectionExistsGuard(input.publicId)
  const stmts: AtomicStatement[] = [
    audit(ctx, input.publicId, [input.productPublicId], "reorder"),
    ...reindexStatements(
      p.db,
      changed.map((member) => member.publicId),
      ctx.now,
      ctx.requestId,
      guard,
    ),
    ...changed.map((member) =>
      p.db
        .update(collectionVariants)
        .set({ position: member.next })
        .where(
          and(
            eq(collectionVariants.collectionId, row.id),
            inArray(
              collectionVariants.variantId,
              p.db
                .select({ id: productVariants.id })
                .from(productVariants)
                .where(eq(productVariants.productId, member.productId)),
            ),
          ),
        )
        .toSQL(),
    ),
  ]
  if (changed.length > 0) {
    try {
      await p.atomic(stmts)
    } catch (error) {
      if (error instanceof CollectionError) throw error
      mapCollectionWriteError(error)
    }
    await purgeCatalogListings(p)
  }
  return { publicId: input.publicId, productPublicIds: order.map((member) => member.publicId) }
}
