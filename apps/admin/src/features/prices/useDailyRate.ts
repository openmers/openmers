import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { getLocale } from "../../paraglide/runtime.js"

/** The central bank's rate for one unit of `from` in `to`, and the day it is of. */
export function useDailyRate(from: string | undefined, to: string) {
  const { data, error } = useQuery(rpc.admin.priceLists.rates.queryOptions({ input: {} }))
  if (data === undefined) return { rate: error ? null : undefined }
  const [a, b] = [data?.lira[from ?? ""], data?.lira[to]]
  // the same rounding as on the server
  return { rate: a && b ? Number((a / b).toPrecision(8)) : null, day: data?.day }
}

export type DailyRate = ReturnType<typeof useDailyRate>

/** "1 USD = 51.5072 TRY", told from the dearer currency so the number is easy to read. */
export function rateText(from: string, to: string, rate: number): string {
  const [one, other, value] = rate < 1 ? [to, from, 1 / rate] : [from, to, rate]
  const number = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 4 }).format(value)
  return `1 ${one} = ${number} ${other}`
}
