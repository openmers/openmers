import { z } from "zod"
import { catalogSortSchema } from "../shared/catalogSort"
import { checkoutFieldsSchema } from "../shared/checkoutFields"
import { customerEventsSchema } from "../shared/customerEvents"
import { legalPageRoleSchema } from "../shared/legalPages"
import { procedure } from "../shared/procedure"
import { shownFieldSchema } from "../shared/shownField"
import { THEME_APPEARANCES } from "../shared/themeSettings"
import { storefrontAppSchema } from "./apps"
import { shopBlog, shopCover } from "./blog"
import { shopFeedItem } from "./feedItem"
import { shopImage } from "./image"
import { shopCatalogOffers } from "./offers"
import { shopPageRedirect, shopRedirect } from "./redirects"

// Storefront catalog (02-katalog §4): reads only the read model (`catalog_index`, `product_view`).
// Public, no internal id; cursors are opaque strings.

export const shopCatalogCard = z.object({
  product: z.string(),
  slug: z.string(),
  name: z.string(),
  sku: z.string(),
  thumb: shopImage.nullable(),
  priceMin: z.number().int().nullable(),
  priceMax: z.number().int().nullable(),
  /** Price before the discount of `priceMin`; `null` when it is not reduced. */
  priceWas: z.number().int().nullable(),
  currency: z.string(),
  stockBucket: z.enum(["out", "low", "in_stock"]),
  leadTimeDays: z.number().int().nullable(),
})

export const shopCatalogPage = z.object({
  items: z.array(shopCatalogCard),
  nextCursor: z.string().nullable(),
})

const shopCollectionLink = z.object({ name: z.string(), slug: z.string() })

export const shopPage = z.object({
  publicId: z.string(),
  title: z.string(),
  bodyMd: z.string(),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  robots: z.string().nullable(),
  slug: z.string(),
  alternates: z.array(z.object({ lang: z.string(), slug: z.string() })),
  /** Public custom fields that are filled in. */
  fields: z.array(shownFieldSchema),
})

export const shopCollection = z.object({
  publicId: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  robots: z.string().nullable(),
  slug: z.string(),
  parent: shopCollectionLink.nullable(),
  /** `facets`: the values (`facet:value`) that turn this collection into the child; mostly none. */
  children: z.array(shopCollectionLink.extend({ facets: z.array(z.string()) })),
  image: shopCover.nullable(),
  /** Order to list the products in until the visitor picks one. */
  defaultSort: catalogSortSchema,
  alternates: z.array(z.object({ lang: z.string(), slug: z.string() })),
  /** Public custom fields that are filled in. */
  fields: z.array(shownFieldSchema),
})

/** One renderable navigation entry with resolved storefront `href` and nested children. */
export type ShopMenuItem = {
  label: string
  href: string
  children: ShopMenuItem[]
}

const shopMenuItemSchema: z.ZodType<ShopMenuItem> = z.lazy(() =>
  z.object({
    label: z.string(),
    href: z.string(),
    children: z.array(shopMenuItemSchema),
  }),
)

export const shopMenu = z.object({
  handle: z.string(),
  items: z.array(shopMenuItemSchema),
})

const cursor = z.string().max(512).optional()
const limit = z.number().int().min(1).max(100).optional()
const sort = catalogSortSchema.optional()
const searchTerm = z.string().trim().min(1).max(200)
const filters = {
  /** Collection public id. */
  collection: z.string().max(64).optional(),
  /** `facetCode:valueCode`, all required. */
  facets: z.array(z.string().max(129)).max(10).optional(),
}

const placeKind = z.enum(["product", "collection"])

export const shopCatalog = {
  ...shopBlog,
  /** Resolved channel basics for building language-aware storefront URLs. */
  channelInfo: procedure.output(
    z.object({
      code: z.string(),
      name: z.string().nullable(),
      /** Where the shop ships from; the checkout form starts with it. */
      country: z.string().nullable(),
      type: z.enum(["b2c", "b2b", "hybrid"]),
      defaultLang: z.string(),
      /** What prices are shown in without a market. */
      currency: z.string(),
      /** Language → short merchant text, such as a menu label → its translation. */
      texts: z.record(z.string(), z.record(z.string(), z.string())),
      langs: z.array(z.string()),
      /** `short`: products and collections stand right behind the domain; `clashes` lists, per language, the collections that do not. */
      addresses: z.object({
        short: z.boolean(),
        clashes: z.record(z.string(), z.array(z.string())),
      }),
      markets: z.array(
        z.object({ id: z.string(), name: z.string(), currency: z.string(), lang: z.string() }),
      ),
      checkoutFields: checkoutFieldsSchema,
      /** Enabled pixels only. */
      customerEvents: customerEventsSchema,
      /** Suggested tips in percent; `null` where the shop takes none. */
      tipPercents: z.array(z.number().int()).nullable(),
      /** IANA time zone the shop shows dates in. */
      timezone: z.string(),
      themeVars: z.record(z.string(), z.string()).optional(),
      /** Colors on a dark page, and when a page is dark. */
      themeDarkVars: z.record(z.string(), z.string()).optional(),
      themeAppearance: z.enum(THEME_APPEARANCES).optional(),
      /** Set while the shop is closed to visitors; `password`: some may still get in. */
      closed: z.object({ message: z.string(), password: z.boolean() }).nullable(),
      /** Without an e-mail service a new account cannot be confirmed, nor a password reset. */
      sendsEmail: z.boolean(),
      /** Origin of the shop's images; an app's view may show those and the storefront's own. */
      mediaOrigin: z.string().nullable(),
      /** What the shop's own small apps add to it. */
      apps: z.array(storefrontAppSchema),
      /** Store details the merchant filled in; empty text and `null` show nothing. */
      brand: z.object({
        logoUrl: z.string().nullable(),
        address: z.string(),
        contactEmail: z.string(),
        /** Language code → home page description. */
        description: z.record(z.string(), z.string()),
      }),
    }),
  ),
  list: procedure.input(z.object({ ...filters, sort, cursor, limit })).output(shopCatalogPage),
  /** Facet value counts; `q` narrows them to the product hits of a search query. */
  facets: procedure.input(z.object({ ...filters, q: searchTerm.optional() })).output(
    z.object({
      items: z.array(
        z.object({
          facet: z.string(),
          value: z.string(),
          /** Names in the language of the request; null when none is written. */
          facetName: z.string().nullable(),
          valueName: z.string().nullable(),
          count: z.number().int(),
        }),
      ),
    }),
  ),
  search: procedure
    .input(z.object({ ...filters, q: searchTerm, sort, cursor, limit }))
    .output(shopCatalogPage),
  /** Storefront "You may also like" cards for a product: active, channel-visible related links. */
  related: procedure
    .input(z.object({ product: z.string().min(1).max(64) }))
    .output(shopCatalogPage),
  /** The ready product page model (`product_view.data`); unknown slug 404. */
  product: procedure
    .input(z.object({ slug: z.string().min(1).max(200) }))
    .output(z.object({ product: z.record(z.string(), z.unknown()) })),
  /** The ready collection page model; unknown slug 404. */
  collection: procedure
    .input(z.object({ slug: z.string().min(1).max(200) }))
    .output(shopCollection),
  /** The ready content page model; only a published page is served, unknown slug 404. */
  page: procedure.input(z.object({ slug: z.string().min(1).max(200) })).output(shopPage),
  /** A channel's navigation menu with resolved storefront hrefs; unknown handle is empty, not an error. */
  menu: procedure
    .input(
      z.object({ handle: z.string().min(1).max(40), lang: z.string().min(1).max(16).optional() }),
    )
    .output(shopMenu),
  offers: shopCatalogOffers,
  /** Published, channel-linked pages assigned to legal roles, in role order. */
  legalPages: procedure.output(
    z.object({
      items: z.array(z.object({ role: legalPageRoleSchema, title: z.string(), slug: z.string() })),
    }),
  ),
  /** The product or collection a slug names, for addresses without a section; an old slug gives the current one. */
  place: procedure
    .input(z.object({ slug: z.string().min(1).max(200), kind: placeKind.optional() }))
    .output(z.object({ kind: placeKind, slug: z.string() })),
  /** An old slug of a published product/collection/page/post/tag: the current slug (301) or 404. */
  resolveSlug: procedure
    .input(
      z.object({
        slug: z.string().min(1).max(200),
        kind: z.enum(["product", "collection", "page", "post", "postTag"]).default("product"),
      }),
    )
    .output(z.object({ slug: z.string() })),
  redirect: shopRedirect,
  pageRedirect: shopPageRedirect,
  /** Products for shopping sites: one item per variant, `limit` counts products. */
  feed: procedure.input(z.object({ cursor: z.string().max(64).optional(), limit })).output(
    z.object({
      items: z.array(shopFeedItem),
      nextCursor: z.string().nullable(),
    }),
  ),
  /** One page of storefront sitemap entries (channel-visible records only). */
  sitemap: procedure
    .input(
      z.object({
        type: z.enum(["products", "collections", "pages", "posts"]),
        lang: z.string().min(1).max(16),
        cursor: z.string().max(64).optional(),
        limit: z.number().int().min(1).max(1000).optional(),
      }),
    )
    .output(
      z.object({
        items: z.array(
          z.object({
            slug: z.string(),
            lastmod: z.number().int(),
            alternates: z.array(z.object({ lang: z.string(), slug: z.string() })),
          }),
        ),
        nextCursor: z.string().nullable(),
      }),
    ),
}
