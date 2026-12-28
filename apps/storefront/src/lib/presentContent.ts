import type { ShopClient } from "./api"
import type { CatalogSort } from "./catalogFilters"
import type { ShownField } from "./customFields"
import { renderContent } from "./markdown"
import { buildPath } from "./routes"

type Collection = Awaited<ReturnType<ShopClient["catalog"]["collection"]>>

export type CollectionLinkModel = { name: string; href: string }
export type CollectionModel = {
  title: string
  description: string | null
  seoTitle: string | null
  seoDescription: string | null
  robots: string | null
  parent: CollectionLinkModel | null
  /** `facets`: the filter that shows the same products as the child. */
  children: (CollectionLinkModel & { facets?: string[] })[]
  image?: { url: string; alt?: string } | null
  /** Order the products are in until the visitor picks one. */
  defaultSort?: CatalogSort
  hreflang: { lang: string; slug: string }[]
  /** The shop's own fields. */
  fields?: ShownField[]
}

/** `shop.catalog.collection` → collection page model with language-aware collection links. */
export function toCollection(
  collection: Collection,
  lang: string,
  defaultLang: string,
): CollectionModel {
  const link = (entry: { name: string; slug: string }): CollectionLinkModel => ({
    name: entry.name,
    href: buildPath({ lang, section: "collections", slug: entry.slug }, defaultLang),
  })
  return {
    title: collection.name,
    description: collection.description,
    seoTitle: collection.seoTitle,
    seoDescription: collection.seoDescription,
    robots: collection.robots,
    parent: collection.parent ? link(collection.parent) : null,
    children: collection.children.map((child) => ({ ...link(child), facets: child.facets })),
    image: collection.image,
    defaultSort: collection.defaultSort,
    hreflang: collection.alternates,
    fields: collection.fields,
  }
}

type Page = Awaited<ReturnType<ShopClient["catalog"]["page"]>>

export type PageModel = {
  title: string
  html: string
  seoTitle: string | null
  seoDescription: string | null
  robots: string | null
  hreflang: { lang: string; slug: string }[]
  /** The shop's own fields. */
  fields?: ShownField[]
}

/** `shop.catalog.page` → content page model; the Markdown body is rendered to sanitized HTML. */
export function toPage(page: Page): PageModel {
  return {
    title: page.title,
    html: renderContent(page.bodyMd),
    seoTitle: page.seoTitle,
    seoDescription: page.seoDescription,
    robots: page.robots,
    hreflang: page.alternates,
    fields: page.fields,
  }
}
