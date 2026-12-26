import { type ShopItem, shop } from "@openmers/app"
import type { Line } from "../lib/link"

export type Row = ShopItem & { quantity: number }

/** The items of a link as the shop sells them now; names and prices never come from the link. */
export async function rowsOf(lines: Line[] | null): Promise<Row[]> {
  if (!lines) return []
  const amounts = new Map(lines.map(({ variant, quantity }) => [variant, quantity]))
  const items = await shop.items([...amounts.keys()])
  return items.map((item) => ({ ...item, quantity: amounts.get(item.variant) ?? 1 }))
}

export function money(minor: number, currency: string, lang: string): string {
  const format = new Intl.NumberFormat(lang, { style: "currency", currency })
  return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}

export const canBuy = ({ price, stockBucket }: ShopItem) => price !== null && stockBucket !== "out"
