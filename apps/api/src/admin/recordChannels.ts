import { pathForms } from "@openmers/core"
import {
  channelStockLocations,
  collectionChannels,
  collections,
  customerChannels,
  customers,
  facetChannels,
  facets,
  facetValueChannels,
  facetValues,
  media,
  mediaChannels,
  pageChannels,
  pages,
  paymentMethodChannels,
  paymentMethods,
  postChannels,
  posts,
  productChannels,
  products,
  productVariants,
  promotionChannels,
  promotions,
  redirects,
  shippingMethodChannels,
  shippingMethods,
  stockLocations,
  stockOrders,
} from "@openmers/db"
import { and, eq, inArray, or } from "drizzle-orm"
import type { ApiContext } from "../rpc/base"

type Db = ApiContext["platform"]["db"]

/** Channel links of a channel-linked record, looked up by its external key. Variants use their product's. */
export const RECORD_CHANNELS = {
  promotions: (db: Db, key: string) =>
    db
      .select({ channelId: promotionChannels.channelId })
      .from(promotionChannels)
      .innerJoin(promotions, eq(promotions.id, promotionChannels.promotionId))
      .where(eq(promotions.publicId, key)),
  shippingMethods: (db: Db, key: string) =>
    db
      .select({ channelId: shippingMethodChannels.channelId })
      .from(shippingMethodChannels)
      .innerJoin(shippingMethods, eq(shippingMethods.id, shippingMethodChannels.shippingMethodId))
      .where(eq(shippingMethods.publicId, key)),
  paymentMethods: (db: Db, key: string) =>
    db
      .select({ channelId: paymentMethodChannels.channelId })
      .from(paymentMethodChannels)
      .innerJoin(paymentMethods, eq(paymentMethods.id, paymentMethodChannels.paymentMethodId))
      .where(eq(paymentMethods.code, key)),
  products: (db: Db, key: string) =>
    db
      .select({ channelId: productChannels.channelId })
      .from(productChannels)
      .innerJoin(products, eq(products.id, productChannels.productId))
      .where(eq(products.publicId, key)),
  variants: (db: Db, key: string) =>
    db
      .select({ channelId: productChannels.channelId })
      .from(productChannels)
      .innerJoin(productVariants, eq(productVariants.productId, productChannels.productId))
      .where(eq(productVariants.publicId, key)),
  locations: (db: Db, key: string) =>
    db
      .select({ channelId: channelStockLocations.channelId })
      .from(channelStockLocations)
      .innerJoin(stockLocations, eq(stockLocations.id, channelStockLocations.locationId))
      .where(eq(stockLocations.publicId, key)),
  stockOrders: (db: Db, key: string) =>
    db
      .selectDistinct({ channelId: channelStockLocations.channelId })
      .from(channelStockLocations)
      .innerJoin(
        stockOrders,
        or(
          eq(stockOrders.locationId, channelStockLocations.locationId),
          eq(stockOrders.sourceLocationId, channelStockLocations.locationId),
        ),
      )
      .where(eq(stockOrders.publicId, key)),
  media: (db: Db, key: string) =>
    db
      .select({ channelId: mediaChannels.channelId })
      .from(mediaChannels)
      .innerJoin(media, eq(media.id, mediaChannels.mediaId))
      .where(eq(media.publicId, key)),
  collections: (db: Db, key: string) =>
    db
      .select({ channelId: collectionChannels.channelId })
      .from(collectionChannels)
      .innerJoin(collections, eq(collections.id, collectionChannels.collectionId))
      .where(eq(collections.publicId, key)),
  pages: (db: Db, key: string) =>
    db
      .select({ channelId: pageChannels.channelId })
      .from(pageChannels)
      .innerJoin(pages, eq(pages.id, pageChannels.pageId))
      .where(eq(pages.publicId, key)),
  posts: (db: Db, key: string) =>
    db
      .select({ channelId: postChannels.channelId })
      .from(postChannels)
      .innerJoin(posts, eq(posts.id, postChannels.postId))
      .where(eq(posts.publicId, key)),
  facets: (db: Db, key: string) =>
    db
      .select({ channelId: facetChannels.channelId })
      .from(facetChannels)
      .innerJoin(facets, eq(facets.id, facetChannels.facetId))
      .where(eq(facets.code, key)),
  redirects: (db: Db, key: string) => {
    // The unique index is (channel_id, from_path): the same path may exist in several channels.
    const at = key.indexOf(FACET_VALUE_SEPARATOR)
    return db
      .select({ channelId: redirects.channelId })
      .from(redirects)
      .where(
        and(
          eq(redirects.channelId, Number(key.slice(0, at))),
          inArray(redirects.fromPath, redirectKeyForms(key.slice(at + 1))),
        ),
      )
  },
  customers: (db: Db, key: string) =>
    db
      .select({ channelId: customerChannels.channelId })
      .from(customerChannels)
      .innerJoin(customers, eq(customers.id, customerChannels.customerId))
      .where(eq(customers.publicId, key)),
  facetValues: (db: Db, key: string) => {
    const at = key.indexOf(FACET_VALUE_SEPARATOR)
    const facetCode = at === -1 ? key : key.slice(0, at)
    const code = at === -1 ? "" : key.slice(at + 1)
    return db
      .select({ channelId: facetValueChannels.channelId })
      .from(facetValueChannels)
      .innerJoin(facetValues, eq(facetValues.id, facetValueChannels.facetValueId))
      .innerJoin(facets, eq(facets.id, facetValues.facetId))
      .where(and(eq(facets.code, facetCode), eq(facetValues.code, code)))
  },
}

/** Internal composite key for a facet value record check; codes are unique per facet, not globally. */
const FACET_VALUE_SEPARATOR = "\u0000"

export function facetValueKey(facetCode: string, code: string): string {
  return `${facetCode}${FACET_VALUE_SEPARATOR}${code}`
}

/** Internal composite key for a redirect record check: the request channel's id plus the from path. */
export function redirectKey(channelId: number, fromPath: string): string {
  return `${channelId}${FACET_VALUE_SEPARATOR}${fromPath}`
}

// A redirect may be stored raw or encoded; an invalid path has no row, so the core call reports it.
function redirectKeyForms(key: string): string[] {
  try {
    return pathForms(key)
  } catch {
    return [key]
  }
}
