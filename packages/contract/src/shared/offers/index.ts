import type { z } from "zod"
import { bannerConfig } from "./banner"
import { bannerTemplates } from "./bannerTemplates"

export * from "./banner"
export * from "./fields"

/** Kind of a sales tool → what it can be set to. The admin, the agent, the shop and `core` read this one list. */
export const OFFER_CONFIGS = {
  banner: bannerConfig,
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
  [K in OfferKind]: (lang: string) => { id: string; name: string; config: OfferConfig<K> }[]
} = {
  banner: bannerTemplates,
}

/** The settings of each kind that visitors read, so they can be translated. */
const TEXTS: { [K in OfferKind]: readonly (keyof OfferConfig<K>)[] } = {
  banner: ["text", "buttonLabel"],
}

/** Every text of one that visitors read. */
export function offerTexts(kind: OfferKind, config: Record<string, unknown>): string[] {
  return (TEXTS[kind] as readonly string[]).flatMap((key) => {
    const text = config[key]
    return typeof text === "string" && text ? [text] : []
  })
}

/** Reads a stored or a typed config; throws a `ZodError` on what does not fit. */
export const parseOfferConfig = <K extends OfferKind>(kind: K, value: unknown): OfferConfig<K> =>
  OFFER_CONFIGS[kind].parse(value) as OfferConfig<K>
