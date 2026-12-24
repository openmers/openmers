import { t } from "./i18n"

const FALLBACK_LOCALE = "en-US"
export const NO_PRICE = "Price on request"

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

/** `{ wasText }` for a reduced price, nothing otherwise. */
export function wasText(was: number | null | undefined, currency: string, lang: string) {
  return was == null ? {} : { wasText: formatPrice(was, currency, lang) }
}
