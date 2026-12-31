import type { ShopClient } from "../api"

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "")

/**
 * The items a bundle form asks for. `tier` is the chosen row: `quantity-<row>` pieces, whose variants are
 * in `unit-<row>` when the buyer picked them one by one. Without rows, every `unit` is a piece (a set) and
 * every `count-<variant>` a number of pieces (a mix).
 */
export function bundleLines(form: FormData): { variant: string; quantity: number }[] {
  const lines = new Map<string, number>()
  const add = (variant: string, quantity: number) => {
    if (variant && Number.isInteger(quantity) && quantity > 0) {
      lines.set(variant, (lines.get(variant) ?? 0) + quantity)
    }
  }
  const row = text(form.get("tier"))
  if (row) {
    const units = form.getAll(`unit-${row}`).map(text)
    if (units.length > 0) for (const unit of units) add(unit, 1)
    else add(text(form.get("variant")), Number(text(form.get(`quantity-${row}`))))
  }
  form.getAll("unit").forEach((unit, index) => {
    add(text(unit), Number(text(form.getAll("unit-quantity")[index] ?? null) || 1))
  })
  for (const [name, value] of form) {
    if (name.startsWith("count-")) add(name.slice("count-".length), Number(text(value)))
  }
  return [...lines].map(([variant, quantity]) => ({ variant, quantity }))
}

/** Puts them into the cart; false when one of them could not be added. */
export async function addBundle(form: FormData, api: ShopClient): Promise<boolean> {
  const lines = bundleLines(form)
  if (lines.length === 0) return false
  const { results } = await api.cart.addLines({ lines: lines.slice(0, 50) })
  return results.every(({ status }) => status === "added")
}
