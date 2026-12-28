import { type UnitMeasure, unitMeasureSchema, unitPrice } from "@openmers/contract/unitMeasure"
import { z } from "zod"
import { m } from "../paraglide/messages.js"
import type { ShopClient } from "./api"
import { type ShownField, shownFieldsSchema } from "./customFields"
import { formatPrice, priceText, wasText } from "./money"
import { type PersonalizationModel, toPersonalization } from "./personalization"
import { quantityPrices } from "./quantityPrices"
import type { QuantityRule } from "./quantityRule"
import type { CardRating } from "./ratings"
import { buildPath } from "./routes"

export { formatPrice, priceText } from "./money"

type Card = Awaited<ReturnType<ShopClient["catalog"]["list"]>>["items"][number]

// Presentation models: everything a theme template sees is already resolved (01-storefront).

export type ImageModel = { src: string; srcset: string | null; alt: string }
export type CardModel = {
  href: string
  name: string
  priceText: string
  /** Price before the discount; only for a reduced price. */
  wasText?: string
  image: ImageModel | null
  /** Approved rating aggregate for the card stars; null when there are none. */
  rating: CardRating | null
}
export type VariantModel = {
  /** Public variant id (`variants[].id`), the add-to-cart target. */
  id: string
  sku: string
  label: string
  priceText: string
  /** Price before the discount; only for a reduced price. */
  wasText?: string
  /** Minor units; `null` without a price. */
  price?: number | null
  /** What each piece costs from a quantity on; only where more pieces cost less or more each. */
  quantityPrices?: { from: number; priceText: string }[]
  /** Price per litre, kilogram…; only for a variant with a unit measure. */
  unitPriceText?: string
  inStock: boolean
  /** Smallest quantity and its steps; `null` when any quantity can be ordered. */
  quantityRule?: QuantityRule | null
  /** Option code → value code. */
  options: Record<string, string>
  /** Pictures of this variant; empty when it has none of its own to show. */
  images: ImageModel[]
  /** What is inside when the variant is a set. */
  contents: { name: string; quantity: number }[]
  /** The shop's own fields of this variant. */
  fields?: ShownField[]
}
export type OptionModel = {
  code: string
  name: string
  values: { code: string; name: string }[]
}
export type ProductSeo = { title: string | null; description: string | null }
export type ProductStockBucket = "out" | "low" | "in_stock"
export type ProductModel = {
  /** Public product id; absent only in hand-built models (structured data, tests). */
  id?: string | null
  title: string
  priceText: string
  wasText?: string
  /** Brand or maker. */
  vendor?: string | null
  /** Not taken back by the shop. */
  finalSale?: boolean
  description: string | null
  seo: ProductSeo
  robots?: string | null
  hreflang: { lang: string; slug: string }[]
  /** Public ids of the channel-visible collections, first = primary for related products. */
  collections: string[]
  images: ImageModel[]
  /** Addresses of the product's videos, shown after the pictures. */
  videos?: string[]
  variants: VariantModel[]
  /** Options in shop order with translated names. */
  options: OptionModel[]
  /** Minor units; price for structured data (the rendered text stays `priceText`). */
  price: { min: number | null; max: number | null; currency: string }
  /** Best availability across variants, for structured data. */
  stockBucket: ProductStockBucket
  /** Product-level input definition inherited by variants without their own; `null` when disabled. */
  personalization: PersonalizationModel | null
  /** The shop's own fields of the product. */
  fields?: ShownField[]
}

function image(img: Card["thumb"], alt: string): ImageModel | null {
  return img ? { src: img.url, srcset: img.srcset, alt } : null
}

export function toCard(
  card: Card,
  lang: string,
  defaultLang: string,
  rating: CardRating | null = null,
): CardModel {
  return {
    href: buildPath({ lang, section: "products", slug: card.slug }, defaultLang),
    name: card.name,
    priceText: priceText(card.priceMin, card.priceMax, card.currency, lang),
    ...wasText(card.priceWas, card.currency, lang),
    image: image(card.thumb, card.name),
    rating,
  }
}

const imageSchema = z.object({
  url: z.string(),
  srcset: z.string().nullable().catch(null),
  alt: z.string().optional().catch(undefined),
})
// Only the fields the default theme renders; the rest of the read model is ignored.
const productViewSchema = z.object({
  product: z.string().optional(),
  name: z.string(),
  vendor: z.string().nullable().catch(null),
  finalSale: z.boolean().catch(false),
  description: z.string().nullable().catch(null),
  seo: z
    .object({
      title: z.string().nullable().catch(null),
      description: z.string().nullable().catch(null),
    })
    .catch({ title: null, description: null }),
  robots: z.string().nullable().catch(null),
  hreflang: z.array(z.object({ lang: z.string(), slug: z.string() })).catch([]),
  fields: shownFieldsSchema,
  collections: z.array(z.string()).catch([]),
  images: z.array(imageSchema).catch([]),
  videos: z.array(z.object({ url: z.string() })).catch([]),
  options: z
    .array(
      z.object({
        code: z.string(),
        name: z.string().optional(),
        values: z.array(z.object({ code: z.string(), name: z.string() })),
      }),
    )
    .catch([]),
  price: z.object({
    min: z.number().nullable(),
    max: z.number().nullable(),
    was: z.number().nullish().catch(null),
    currency: z.string(),
  }),
  variants: z
    .array(
      z.object({
        id: z.string(),
        sku: z.string(),
        options: z.record(z.string(), z.string()).catch({}),
        prices: z
          .array(
            z.object({
              minQty: z.number().catch(1),
              amount: z.number(),
              was: z.number().optional().catch(undefined),
              currency: z.string().optional(),
            }),
          )
          .catch([]),
        stock: z.string(),
        quantityRule: z.object({ min: z.number(), step: z.number() }).nullable().catch(null),
        images: z.array(imageSchema).catch([]),
        unitMeasure: unitMeasureSchema.nullable().catch(null),
        fields: shownFieldsSchema,
        contents: z.array(z.object({ name: z.string(), quantity: z.number() })).catch([]),
      }),
    )
    .catch([]),
})

/** `€20.00 / 1 l` */
function unitPriceText(amount: number, measure: UnitMeasure, currency: string, lang: string) {
  const unit = measure.perUnit === "m2" ? "m²" : measure.perUnit === "item" ? "" : measure.perUnit
  const per = [measure.perQuantity, unit].filter(Boolean).join(" ")
  return `${formatPrice(unitPrice(amount, measure), currency, lang)} / ${per}`
}

/** `shop.catalog.product` data → product page model; throws if the read model lacks core fields. */
export function toProduct(data: Record<string, unknown>, lang = "en"): ProductModel {
  const view = productViewSchema.parse(data)
  const { currency } = view.price
  const stockBucket: ProductStockBucket = view.variants.some((v) => v.stock === "in_stock")
    ? "in_stock"
    : view.variants.some((v) => v.stock === "low")
      ? "low"
      : "out"
  // Variant options are codes; show the translated value names.
  const valueName = (option: string, value: string) =>
    view.options.find((o) => o.code === option)?.values.find((v) => v.code === value)?.name ?? value
  const images = (list: typeof view.images): ImageModel[] =>
    list.map((img) => ({ src: img.url, srcset: img.srcset, alt: img.alt ?? view.name }))
  return {
    id: view.product ?? null,
    title: view.name,
    priceText: priceText(view.price.min, view.price.max, currency, lang),
    ...wasText(view.price.was, currency, lang),
    vendor: view.vendor,
    finalSale: view.finalSale,
    description: view.description,
    seo: view.seo,
    robots: view.robots,
    hreflang: view.hreflang,
    collections: view.collections,
    images: images(view.images),
    videos: view.videos.map((video) => video.url),
    price: { min: view.price.min, max: view.price.max, currency },
    stockBucket,
    personalization: toPersonalization(data.personalization, lang, currency),
    fields: view.fields,
    options: view.options.map((option) => ({ ...option, name: option.name ?? option.code })),
    variants: view.variants.map((v) => {
      const amount = v.prices[0]?.amount ?? null
      const variantCurrency = v.prices[0]?.currency ?? currency
      return {
        id: v.id,
        sku: v.sku,
        label:
          Object.entries(v.options)
            .map(([option, value]) => valueName(option, value))
            .join(" / ") || (view.variants.length > 1 ? v.sku : view.name),
        priceText:
          amount === null ? m.price_on_request() : formatPrice(amount, variantCurrency, lang),
        ...wasText(v.prices[0]?.was, variantCurrency, lang),
        price: amount,
        ...quantityPrices(v.prices, variantCurrency, lang),
        ...(amount !== null && v.unitMeasure
          ? { unitPriceText: unitPriceText(amount, v.unitMeasure, variantCurrency, lang) }
          : {}),
        inStock: v.stock !== "out",
        quantityRule: v.quantityRule,
        options: v.options,
        images: images(v.images),
        contents: v.contents,
        fields: v.fields,
      }
    }),
  }
}
