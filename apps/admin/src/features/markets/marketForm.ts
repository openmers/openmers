import { m } from "../../paraglide/messages.js"
export type MarketRow = {
  id: string
  name: string
  currency: string
  lang: string
  enabled: boolean
  position: number
  pricedVariantCount: number
}

export type MarketValues = {
  name: string
  currency: string
  lang: string
  enabled: boolean
  position: string
}

export const emptyMarket: MarketValues = {
  name: "",
  currency: "",
  lang: "",
  enabled: true,
  position: "0",
}

export function toMarketValues(row: MarketRow): MarketValues {
  return {
    name: row.name,
    currency: row.currency,
    lang: row.lang,
    enabled: row.enabled,
    position: String(row.position),
  }
}

export type MarketErrors = Partial<
  Record<"name" | "currency" | "lang" | "position" | "form", string>
>

/** Mirrors the limits in `packages/contract/src/admin/markets.ts`; the API validates again. */
export const MARKET_NAME_MAX_LENGTH = 100
export const MARKET_LANG_MIN_LENGTH = 2
export const MARKET_LANG_MAX_LENGTH = 10
export const MARKET_POSITION_MAX = 9999

export function validateMarket(values: MarketValues): MarketErrors {
  const errors: MarketErrors = {}
  const name = values.name.trim()
  if (!name) errors.name = m.name_is_required_2()
  else if (name.length > MARKET_NAME_MAX_LENGTH) errors.name = m.name_is_too_long()
  if (!/^[A-Z]{3}$/.test(values.currency.trim())) errors.currency = m.use_a_3_letter_code()
  const lang = values.lang.trim()
  if (lang.length < MARKET_LANG_MIN_LENGTH) errors.lang = m.language_code_is_required()
  else if (lang.length > MARKET_LANG_MAX_LENGTH) errors.lang = m.language_code_is_too_long()
  const position = Number(values.position)
  if (!Number.isInteger(position) || position < 0 || position > MARKET_POSITION_MAX) {
    errors.position = m.use_a_whole_number_between_0_and({ max: MARKET_POSITION_MAX })
  }
  return errors
}

export function toMarketInput(values: MarketValues) {
  return {
    name: values.name.trim(),
    currency: values.currency.trim().toUpperCase(),
    lang: values.lang.trim(),
    enabled: values.enabled,
    position: Number(values.position),
  }
}
