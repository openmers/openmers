import { type UnitMeasure, unitMeasureSchema, unitPrice } from "@openmers/contract/unitMeasure"
import { z } from "zod"
import type { ShopClient } from "./api"
import { type ShownField, shownFieldsSchema } from "./customFields"
import { t } from "./i18n"
import { type PersonalizationModel, toPersonalization } from "./personalization"
import type { CardRating } from "./ratings"
import { buildPath } from "./routes"

type Card = Awaited<ReturnType<ShopClient["catalog"]["list"]>>["items"][number]

// Presentation models: everything a theme template sees is already resolved (01-storefront).

export type ImageModel = { src: string; srcset: string | null; alt: string }
export type CardModel = {
  href: string
  name: string
  priceText: string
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
  /** Minor units; `null` without a price. */
  price?: number | null
  /** Price per litre, kilogram…; only for a variant with a unit measure. */
  unitPriceText?: string
  inStock: boolean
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
  /** Brand or maker. */
  vendor?: string | null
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

const FALLBACK_LOCALE = "en-US"
const NO_PRICE = "Price on request"

function moneyFormat(currency: string, lang: string): Intl.NumberFormat {
  try {
    return new Intl.NumberFormat(lang, { style: "currency", currency })
  } catch {
    return new Intl.NumberFormat(FALLBACK_LOCALE, { style: "currency", currency })
  }
}

/** Amounts are integers in the currency's minor unit, rendered in the page language. */
export function formatPrice(minor: number, currency: string, lang: string): string {
  const format = moneyFormat(currency, lang)
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2
  return format.format(minor / 10 ** digits)
}

/** "€10.00", "From €10.00" for a range, a fixed text when there is no price. */
export function priceText(
  min: number | null,
  max: number | null,
  currency: string,
  lang: string,
): string {
  if (min === null) return t(NO_PRICE)
  const text = formatPrice(min, currency, lang)
  return max !== null && max > min ? t("From {price}", { price: text }) : text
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
    currency: z.string(),
  }),
  variants: z
    .array(
      z.object({
        id: z.string(),
        sku: z.string(),
        options: z.record(z.string(), z.string()).catch({}),
        prices: z
          .array(z.object({ amount: z.number(), currency: z.string().optional() }))
          .catch([]),
        stock: z.string(),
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
    vendor: view.vendor,
    description: view.description,
    seo: view.seo,
    robots: view.robots,
    hreflang: view.hreflang,
    collections: view.collections,
    images: images(view.images),
    videos: view.videos.map((video) => video.url),
    price: { min: view.price.min, max: view.price.max, currency },
    stockBucket,
    personalization: toPersonalization(data.personalization, lang),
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
        priceText: amount === null ? t(NO_PRICE) : formatPrice(amount, variantCurrency, lang),
        price: amount,
        ...(amount !== null && v.unitMeasure
          ? { unitPriceText: unitPriceText(amount, v.unitMeasure, variantCurrency, lang) }
          : {}),
        inStock: v.stock !== "out",
        options: v.options,
        images: images(v.images),
        contents: v.contents,
        fields: v.fields,
      }
    }),
  }
}
