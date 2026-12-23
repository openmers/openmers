import type { OrderSetPart } from "@openmers/db"

export type OrderLineContent = Pick<OrderSetPart, "sku" | "name" | "quantity">

/** What a set was made of when it was sold, without the internal stock ids. */
export function contentsOf(raw: unknown): OrderLineContent[] {
  if (typeof raw !== "string") return []
  const parts = JSON.parse(raw) as OrderSetPart[]
  return parts.map(({ sku, name, quantity }) => ({ sku, name, quantity }))
}
