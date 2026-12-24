import { getLocale } from "../../paraglide/runtime.js"

const percentFormat = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 2 })

export function percent(rateBp: number): string {
  return `${percentFormat.format(rateBp / 100)}%`
}
