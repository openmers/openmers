import { RpcError } from "@openmers/contract/client"
import { m } from "../paraglide/messages.js"
import { validCursor } from "./accountOrders"
import type { ChannelInfo, ShopClient } from "./api"
import {
  type CatalogFilters,
  type FacetGroup,
  groupFacets,
  parseCatalogFilters,
  withCatalogFilters,
} from "./catalogFilters"
import { htmlToText } from "./htmlText"
import { type ListingSeo, listingSeo } from "./listingSeo"
import type { CardModel } from "./present"
import { type CollectionModel, toCollection } from "./presentContent"
import { loadRatedCards } from "./ratings"
import { type Alternate, buildPath } from "./routes"

// Collection listing glue for the collection route: read the URL filters, fetch one filtered and
// sorted page plus the facet counts, and build the metadata and next-page link the page renders.

export type CollectionPageData = {
  collection: CollectionModel
  cards: CardModel[]
  filters: CatalogFilters
  facets: FacetGroup[]
  nextPagePath?: string
  title: string
  description: string
  alternates: Alternate[]
  seo: ListingSeo
}

const PAGE_SIZE = 24
const sameLang = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** One collection by slug, or every product when there is no slug; null for an unknown collection. */
export async function loadListing(
  api: ShopClient,
  slug: string | undefined,
  lang: string,
  info: Pick<ChannelInfo, "defaultLang" | "langs">,
  basePath: string,
  url: URL,
): Promise<CollectionPageData | null> {
  if (slug === undefined) {
    const all = await loadCollectionPage(api, null, lang, info.defaultLang, basePath, url)
    const alternates = info.langs.map((l) => ({
      lang: l,
      path: buildPath({ lang: l, section: "products" }, info.defaultLang),
    }))
    return { ...all, alternates }
  }
  try {
    const data = await api.catalog.collection({ slug })
    return await loadCollectionPage(api, data, lang, info.defaultLang, basePath, url)
  } catch (error) {
    if (error instanceof RpcError && error.code === "NOT_FOUND") return null
    throw error
  }
}

/** The whole catalog shown with the collection page. */
const allProducts = (): CollectionModel => ({
  title: m.all_products(),
  description: null,
  seoTitle: null,
  seoDescription: null,
  robots: null,
  parent: null,
  children: [],
  hreflang: [],
})

/** Load one collection page and its metadata. `basePath` is the unfiltered collection URL. */
export async function loadCollectionPage(
  api: ShopClient,
  data: Parameters<typeof toCollection>[0] | null,
  lang: string,
  defaultLang: string,
  basePath: string,
  url: URL,
): Promise<CollectionPageData> {
  const filters = parseCatalogFilters(url.searchParams)
  const own = data?.defaultSort ?? "default"
  // The page's own order is not a choice of the visitor, so it keeps the plain address.
  if (filters.sort === own) filters.sort = null
  const sort = filters.sort ?? own
  const facetInput = {
    ...(data ? { collection: data.publicId } : {}),
    ...(filters.facets.length > 0 ? { facets: filters.facets } : {}),
  }
  // A malformed cursor falls back to the first page instead of an API error.
  const cursor = validCursor(url.searchParams.get("page"), sort)
  const [list, counts] = await Promise.all([
    api.catalog.list({
      ...facetInput,
      cursor,
      limit: PAGE_SIZE,
      ...(sort === "default" ? {} : { sort }),
    }),
    api.catalog.facets(facetInput),
  ])
  const cards = await loadRatedCards(api, list.items, lang, defaultLang)
  const collection = data ? toCollection(data, lang, defaultLang) : allProducts()
  const alternates = collection.hreflang.map((h) => ({
    lang: h.lang,
    path: buildPath({ lang: h.lang, section: "collections", slug: h.slug }, defaultLang),
  }))
  if (!alternates.some((a) => sameLang(a.lang, lang))) {
    alternates.push({ lang, path: basePath })
  }
  return {
    collection,
    cards,
    filters,
    facets: groupFacets(counts.items, filters.facets, lang),
    nextPagePath: list.nextCursor
      ? withCatalogFilters(basePath, filters, list.nextCursor)
      : undefined,
    title: collection.seoTitle?.trim() || collection.title,
    description:
      collection.seoDescription?.trim() ||
      htmlToText(collection.description ?? "") ||
      collection.title,
    alternates,
    seo: listingSeo({ collection, basePath, filters, cursor, found: cards.length }),
  }
}
