import { personalizationRows } from "../../../lib/personalization"
import type { OrderView } from "../../orders"
import { contentRows } from "../templates/data"

export type Pick = {
  name: string
  sku: string
  shelf: string
  image: string | null
  quantity: number
  orders: string[]
  tags: string[]
  personalization: { label: string; value: string }[]
  contents: { name: string; sku: string; quantity: number }[]
}

/**
 * What still has to leave the shelves for these orders, along the shelves: the same goods of several
 * orders are one row. Personalized pieces keep a row of their own, and what is shipped is left out.
 */
export function collectPicks(
  orders: readonly OrderView[],
  bins: ReadonlyMap<string, string>,
  images: ReadonlyMap<string, string>,
  lang: string,
): Pick[] {
  const picks = new Map<string, Pick & { line: OrderView["lines"][number] }>()
  for (const order of orders) {
    for (const line of order.lines) {
      if (line.shippableQuantity <= 0) continue
      const shelf = bins.get(line.publicId) ?? ""
      const key = JSON.stringify([line.sku, line.name, shelf, line.personalization, line.contents])
      const known = picks.get(key)
      if (!known) {
        picks.set(key, {
          line,
          name: line.name,
          sku: line.sku ?? "",
          shelf,
          image: images.get(line.publicId) ?? null,
          quantity: line.shippableQuantity,
          orders: [order.number],
          tags: [...order.tags],
          personalization: personalizationRows(line.personalization, line.labels, lang),
          contents: [],
        })
        continue
      }
      known.quantity += line.shippableQuantity
      known.orders = [...new Set([...known.orders, order.number])]
      known.tags = [...new Set([...known.tags, ...order.tags])]
    }
  }
  return [...picks.values()]
    .map(({ line, ...pick }) => ({
      ...pick,
      contents: contentRows(line.contents, pick.quantity),
    }))
    .sort(
      (a, b) =>
        // goods without a shelf come last
        Number(a.shelf === "") - Number(b.shelf === "") ||
        a.shelf.localeCompare(b.shelf, "en", { numeric: true }) ||
        a.name.localeCompare(b.name),
    )
}
