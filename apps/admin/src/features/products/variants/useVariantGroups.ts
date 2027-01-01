import { useState } from "react"
import type { ProductDetail } from "../productFormState"
import { findVariants, groupVariants } from "../variantGroups"

/** Variants shown at a time: each one reads its own stock. */
export const STEP = 50

export const flip = (set: ReadonlySet<string>, keys: string[], on: boolean) => {
  const next = new Set(set)
  for (const key of keys) on ? next.add(key) : next.delete(key)
  return next
}

/** Which variants the list shows: what was searched, how they are grouped and which groups are open. */
export function useVariantGroups(
  { variants, options }: Pick<ProductDetail, "variants" | "options">,
  current: ProductDetail["variants"][number] | undefined,
) {
  const [q, setQ] = useState("")
  const [chosen, setGroup] = useState<string | null>()
  const group = chosen === undefined && options.length > 1 ? (options[0]?.code ?? null) : chosen
  const groupOf = (code: string | null | undefined) =>
    current?.optionValues.find((entry) => entry.option === code)?.value ?? ""
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([groupOf(group)]))
  const [limit, setLimit] = useState(STEP)
  // a variant that was just added opens with its group
  const [seen, setSeen] = useState(current?.publicId)
  if (current && current.publicId !== seen) {
    setSeen(current.publicId)
    setOpen(flip(open, [groupOf(group)], true))
  }

  const found = findVariants(variants, options, q)
  const searching = q.trim() !== ""
  // an option that was removed meanwhile groups nothing
  const by = options.some((option) => option.code === group) ? (group ?? null) : null
  const isOpen = (key: string) => searching || open.has(key)
  const groups = groupVariants(found, options, by)
  let room = limit
  let wanted = 0
  const rowsOf = groups.map((item) => {
    const all = !item.label || isOpen(item.key) ? item.variants : []
    wanted += all.length
    const rows = all.slice(0, room)
    room -= rows.length
    return rows
  })
  const shown = rowsOf.flat()

  return {
    q,
    setQ,
    /** Code of the option the groups are made of. */
    by,
    groups,
    /** The variants drawn in each of the groups, in the same order. */
    rowsOf,
    shown,
    total: found.length,
    hidden: wanted - shown.length,
    more: () => setLimit(limit + STEP),
    isOpen,
    toggle: (key: string) => setOpen(flip(open, [key], !open.has(key))),
    toggleAll: (on: boolean) => setOpen(new Set(on ? groups.map((item) => item.key) : [])),
    groupBy: (code: string | null) => {
      setGroup(code)
      setOpen(new Set([groupOf(code)]))
    },
  }
}
