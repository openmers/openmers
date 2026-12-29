import { defineHandlers } from "../../jobs/registry"
import { COLLECTION_RULES_EVENT, collectionRulesHandler } from "../collections"
import { FULL_REINDEX_EVENT } from "../outbox"
import { fullReindexHandler } from "./jobs/fullReindex"
import { reindexProductHandler } from "./jobs/reindexProduct"

export { buildIndexRows } from "./build/buildIndexRows"
export { buildIndex, buildProductView } from "./build/buildProductView"
export { resolveVariantImages } from "./build/resolveVariantImages"
export type { BuiltIndex, ImageRef, IndexRow, ProductSource } from "./build/types"
export {
  FULL_REINDEX_CHUNK,
  fullReindexChunk,
  startFullReindex,
} from "./jobs/fullReindex"
export { PRODUCT_VIEW_MAX_BYTES, reindexProduct } from "./jobs/reindexProduct"
export { findPlace, loadShopAddresses, type Place } from "./queries/addresses"
export {
  getShopCollection,
  resolveCollectionSlug,
  resolveCollectionSlugQuery,
  type ShopCollection,
  type ShopCollectionAlternate,
  type ShopCollectionLink,
} from "./queries/collection"
export {
  type FacetCount,
  type FacetCountsInput,
  facetCounts,
  facetCountsQuery,
} from "./queries/facetCounts"
export { type FilterInput, MAX_FILTERS, type MatchFilter } from "./queries/filters"
export { getProductView, getProductViewQuery } from "./queries/getProductView"
export {
  type CatalogSort,
  type ListFilteredInput,
  listCollection,
  listFiltered,
  listFilteredQuery,
} from "./queries/listFiltered"
export {
  getShopMenu,
  type ShopMenu,
  type ShopMenuItem,
} from "./queries/menu"
export {
  getShopPage,
  resolvePageSlug,
  resolvePageSlugQuery,
  type ShopPage,
  type ShopPageAlternate,
} from "./queries/page"
export {
  getShopPost,
  type ShopPost,
  type ShopPostAlternate,
  type ShopPostTag,
} from "./queries/post"
export {
  encodePostCursor,
  listShopPosts,
  POST_LIST_DEFAULT,
  POST_LIST_MAX,
  type ShopPostList,
  type ShopPostListItem,
} from "./queries/posts"
export {
  getShopPostTag,
  resolvePostSlug,
  resolvePostSlugQuery,
  resolvePostTagSlug,
  resolvePostTagSlugQuery,
  type ShopPostTagAlternate,
  type ShopPostTagDetail,
} from "./queries/postTag"
export { type FeedItem, productFeed, shopItems } from "./queries/productFeed"
export { type ShownReference, withReferences } from "./queries/references"
export {
  listRelatedProducts,
  RELATED_PRODUCTS_MAX,
  relatedProductsQuery,
} from "./queries/related"
export { resolveSlug, resolveSlugQuery } from "./queries/resolveSlug"
export { type SearchInput, search, searchQuery } from "./queries/search"
export {
  type CatalogCard,
  type CatalogIndexCtx,
  CatalogIndexError,
  type CatalogPage,
  PAGE_MAX as CATALOG_PAGE_MAX,
  toCard,
} from "./queries/shared"
export {
  SITEMAP_DEFAULT,
  SITEMAP_MAX,
  type SitemapAlternate,
  type SitemapItem,
  type SitemapPage,
  type SitemapType,
  sitemap,
} from "./queries/sitemap"
export { type VariantCard, variantCards } from "./queries/variantCards"
export { whatShows } from "./queries/whatShows"
export type { SearchProvider } from "./search/port"
export { foldText, LANGUAGE_FOLDS, toMatchQuery } from "./text/fold"

/** Outbox handlers of the read model: `reindex(product)`, collection rule chunks and full reindex chunks. */
export const catalogIndexHandlers = defineHandlers({
  "product.changed": reindexProductHandler,
  [COLLECTION_RULES_EVENT]: collectionRulesHandler,
  [FULL_REINDEX_EVENT]: fullReindexHandler,
})
export { BESTSELLER_WINDOW_DAYS, refreshSalesRanks } from "./jobs/salesRanks"
