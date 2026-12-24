import { getLocale } from "../../paraglide/runtime.js"

/** Formats a quantity as an integer with locale-aware digit grouping. */
export function formatQuantity(quantity: number, locale: string = getLocale()): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(quantity)
}
