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

export function validateMarket(values: MarketValues): MarketErrors {
  const errors: MarketErrors = {}
  if (!values.name.trim()) errors.name = "Name is required"
  if (!/^[A-Z]{3}$/.test(values.currency.trim())) errors.currency = "Use a 3-letter code"
  if (values.lang.trim().length < 2) errors.lang = "Language code is required"
  const position = Number(values.position)
  if (!Number.isInteger(position) || position < 0) errors.position = "Use a whole number"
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
