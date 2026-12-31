import type { z } from "zod"
import { afterConfig } from "./after"
import { afterTemplates } from "./afterTemplates"
import { bannerConfig } from "./banner"
import { bannerTemplates } from "./bannerTemplates"
import { bundleConfig } from "./bundle"
import { bundleTemplates } from "./bundleTemplates"
import { cartConfig } from "./cart"
import { cartTemplates } from "./cartTemplates"
import { giftConfig } from "./gift"
import { giftTemplates } from "./giftTemplates"
import { popupConfig } from "./popup"
import { popupTemplates } from "./popupTemplates"
import { upsellConfig } from "./upsell"
import { upsellTemplates } from "./upsellTemplates"

export * from "./after"
export * from "./banner"
export * from "./bundle"
export * from "./bundlePrice"
export * from "./cart"
export * from "./drawings"
export * from "./fields"
export * from "./gift"
export * from "./popup"
export * from "./samples"
export * from "./upsell"

/** Kind of a sales tool → what it can be set to. The admin, the agent, the shop and `core` read this one list. */
export const OFFER_CONFIGS = {
  banner: bannerConfig,
  cart: cartConfig,
  bundle: bundleConfig,
  upsell: upsellConfig,
  gift: giftConfig,
  popup: popupConfig,
  after: afterConfig,
} as const

export type OfferKind = keyof typeof OFFER_CONFIGS
export const OFFER_KINDS = Object.keys(OFFER_CONFIGS) as [OfferKind, ...OfferKind[]]
export type OfferConfig<K extends OfferKind = OfferKind> = z.infer<(typeof OFFER_CONFIGS)[K]>

export const OFFER_STATUSES = ["draft", "scheduled", "live", "paused", "ended"] as const
export type OfferStatus = (typeof OFFER_STATUSES)[number]

/** What the shop counts about one. */
export const OFFER_EVENTS = ["view", "click", "close"] as const
export type OfferEvent = (typeof OFFER_EVENTS)[number]

/** Kind → ready ones to start from, worded in a language. */
export const OFFER_TEMPLATES: {
  [K in OfferKind]: (
    lang: string,
  ) => { id: string; name: string; hint: string; config: OfferConfig<K> }[]
} = {
  banner: bannerTemplates,
  cart: cartTemplates,
  bundle: bundleTemplates,
  upsell: upsellTemplates,
  gift: giftTemplates,
  popup: popupTemplates,
  after: afterTemplates,
}

/** The texts of each kind that visitors read, so they can be translated. */
const TEXTS: { [K in OfferKind]: (config: OfferConfig<K>) => string[] } = {
  banner: ({ text, buttonLabel }) => [text, buttonLabel],
  cart: (config) => [
    config.title,
    config.topText,
    ...config.tiers.map(({ label }) => label),
    config.remainingText,
    config.doneText,
    config.suggestTitle,
    config.note,
    config.checkoutLabel,
    config.emptyText,
  ],
  bundle: ({ heading, buttonLabel, tiers }) => [
    heading,
    buttonLabel,
    ...tiers.flatMap(({ title, subtitle, badge }) => [title, subtitle, badge]),
  ],
  upsell: ({ heading, items }) => [
    heading,
    ...items.flatMap(({ title, subtitle, badge }) => [title, subtitle, badge]),
  ],
  gift: ({ heading, subtitle, badge }) => [heading, subtitle, badge],
  popup: (config) => [
    config.teaserText,
    config.badge,
    config.heading,
    config.text,
    config.buttonLabel,
    config.declineLabel,
    config.legalText,
    ...config.answers.map(({ text }) => text),
    ...config.prizes.map(({ label }) => label),
    config.successHeading,
    config.successText,
    config.successLabel,
  ],
  after: ({ steps }) =>
    steps.flatMap((step) => [
      step.heading,
      step.text,
      step.badge,
      step.acceptLabel,
      step.declineLabel,
    ]),
}

/** Products each kind shows, by public id. */
const PRODUCTS: { [K in OfferKind]?: (config: OfferConfig<K>) => string[] } = {
  cart: ({ suggestions }) => suggestions,
  bundle: ({ mode, products, items, tiers }) =>
    mode === "set"
      ? items.map(({ product }) => product)
      : [...products.slice(0, 24), ...tiers.map(({ gift }) => gift).filter(Boolean)],
  upsell: ({ products, items }) => [
    ...items.map(({ product }) => product),
    ...products.slice(0, 1),
  ],
  popup: ({ type, products }) => (type === "products" ? products : []),
  after: ({ steps }) => steps.map(({ product }) => product).filter(Boolean),
  gift: ({ product, products }) => [...(product ? [product] : []), ...products.slice(0, 1)],
}

function read<T>(
  readers: { [K in OfferKind]?: (config: OfferConfig<K>) => T[] },
  kind: OfferKind,
  config: Record<string, unknown>,
): T[] {
  const parsed = OFFER_CONFIGS[kind].safeParse(config)
  const reader = readers[kind] as ((config: unknown) => T[]) | undefined
  return parsed.success && reader ? reader(parsed.data) : []
}

/** Every text of one that visitors read. */
export const offerTexts = (kind: OfferKind, config: Record<string, unknown>): string[] =>
  read<string>(TEXTS, kind, config).filter(Boolean)

/** Public ids of the products one shows. */
export const offerProducts = (kind: OfferKind, config: Record<string, unknown>): string[] => [
  ...new Set(read<string>(PRODUCTS, kind, config)),
]

/** Reads a stored or a typed config; throws a `ZodError` on what does not fit. */
export const parseOfferConfig = <K extends OfferKind>(kind: K, value: unknown): OfferConfig<K> =>
  OFFER_CONFIGS[kind].parse(value) as OfferConfig<K>
