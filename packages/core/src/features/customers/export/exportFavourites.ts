import { products, productVariants, wishlistItems } from "@openmers/db"
import { and, desc, eq } from "drizzle-orm"
import type { Db } from "../../../platform"

/** Favourites of the customer in one channel, newest first. */
export function exportFavourites(db: Db, customerId: number, channelId: number, limit: number) {
  return db
    .select({
      productId: products.publicId,
      variantId: productVariants.publicId,
      createdAt: wishlistItems.createdAt,
    })
    .from(wishlistItems)
    .innerJoin(products, eq(products.id, wishlistItems.productId))
    .leftJoin(productVariants, eq(productVariants.id, wishlistItems.variantId))
    .where(and(eq(wishlistItems.customerId, customerId), eq(wishlistItems.channelId, channelId)))
    .orderBy(desc(wishlistItems.createdAt), desc(wishlistItems.id))
    .limit(limit)
}
