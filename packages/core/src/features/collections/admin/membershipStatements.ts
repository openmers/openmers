import { collectionVariants, productChannels, products, productVariants } from "@openmers/db"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import { CollectionError } from "./types"

export const MAX_PRODUCTS = 500

/** Products linked to the caller's channel and not deleted; every requested id must be assignable. */
export async function resolveAssignableProductIds(
  db: Db,
  productPublicIds: readonly string[],
  channelId: number,
): Promise<number[]> {
  const unique = [...new Set(productPublicIds.map((id) => id.trim()))]
  if (unique.length !== productPublicIds.length) {
    throw new CollectionError("INVALID_INPUT", "duplicate product id")
  }
  if (unique.length === 0) return []
  if (unique.length > MAX_PRODUCTS) {
    throw new CollectionError("INVALID_INPUT", `at most ${MAX_PRODUCTS} products per call`)
  }
  const rows = await db
    .selectDistinct({ id: products.id, publicId: products.publicId })
    .from(products)
    .innerJoin(productChannels, eq(productChannels.productId, products.id))
    .where(
      and(
        inArray(products.publicId, unique),
        eq(productChannels.channelId, channelId),
        isNull(products.deletedAt),
      ),
    )
  const found = new Set(rows.map((row) => row.publicId))
  const missing = unique.filter((publicId) => !found.has(publicId))
  if (missing.length > 0) {
    throw new CollectionError(
      "INVALID_INPUT",
      `product is not visible on this channel: ${missing.join(", ")}`,
    )
  }
  return rows.map((row) => row.id)
}

/** Every live variant id of the given products (membership is stored per variant). */
export async function variantIdsOfProducts(
  db: Db,
  productIds: readonly number[],
): Promise<number[]> {
  if (productIds.length === 0) return []
  const rows = await db
    .select({ id: productVariants.id })
    .from(productVariants)
    .where(
      and(inArray(productVariants.productId, [...productIds]), isNull(productVariants.deletedAt)),
    )
  return rows.map((row) => row.id)
}

/** Live variants of the given products with their product's `public_id` (positions are per product). */
export async function variantsOfProducts(
  db: Db,
  productIds: readonly number[],
): Promise<{ id: number; productPublicId: string }[]> {
  if (productIds.length === 0) return []
  return db
    .select({ id: productVariants.id, productPublicId: products.publicId })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(
      and(inArray(productVariants.productId, [...productIds]), isNull(productVariants.deletedAt)),
    )
}

/** Member products in their collection order: position, then the lowest variant id (pre-order rows). */
export async function orderedMembers(db: Db, collectionId: number) {
  return db
    .select({
      productId: products.id,
      publicId: products.publicId,
      position: sql<number>`min(${collectionVariants.position})`,
    })
    .from(collectionVariants)
    .innerJoin(productVariants, eq(productVariants.id, collectionVariants.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(eq(collectionVariants.collectionId, collectionId), isNull(products.deletedAt)))
    .groupBy(products.id)
    .orderBy(sql`min(${collectionVariants.position})`, sql`min(${collectionVariants.variantId})`)
}

/** Next free position at the end of the collection's order. */
export async function nextPosition(db: Db, collectionId: number): Promise<number> {
  const rows = await db
    .select({ max: sql<number | null>`max(${collectionVariants.position})` })
    .from(collectionVariants)
    .where(eq(collectionVariants.collectionId, collectionId))
  const max = rows[0]?.max
  return max === null || max === undefined ? 0 : Number(max) + 1
}

/** Product `public_id`s of the current membership; the reindex set on a replace/delete. */
export async function memberProductPublicIds(db: Db, collectionId: number): Promise<string[]> {
  const rows = await db
    .selectDistinct({ publicId: products.publicId })
    .from(collectionVariants)
    .innerJoin(productVariants, eq(productVariants.id, collectionVariants.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(eq(collectionVariants.collectionId, collectionId), isNull(products.deletedAt)))
  return rows.map((row) => row.publicId)
}

/** All product `public_id`s (existing members plus the requested ones) for a replace. */
export async function replaceAffectedProducts(
  db: Db,
  collectionId: number,
  newProductPublicIds: readonly string[],
): Promise<string[]> {
  return [...new Set([...(await memberProductPublicIds(db, collectionId)), ...newProductPublicIds])]
}
