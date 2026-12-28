import { toSlug } from "@openmers/contract/slug"

type Choice = { id: string; inStock: boolean; options: Record<string, string> }

/** Codes keep the letters the shop typed; an address reads better without them (`kırmızı` → `kirmizi`). */
const word = (code: string) => toSlug(code, "en")

/**
 * An address per variant that people and search engines can read: `?color=red&size=m`, options always
 * in the shop's order. A variant that cannot be told apart that way is named by its id
 * (`?variant=…`), which works for every variant.
 */
export function variantAddresses<T extends Choice>(
  variants: readonly T[],
  codes: readonly string[],
) {
  const names = new Map(codes.map((code) => [code, word(code)]))
  const usable = new Set(names.values()).size === codes.length && !names.has("")
  const pairsOf = (variant: T) =>
    codes.flatMap((code): [string, string][] => {
      const value = variant.options[code]
      return value === undefined ? [] : [[names.get(code) ?? "", word(value)]]
    })
  const query = (pairs: [string, string][]) => new URLSearchParams(pairs).toString()
  const all = variants.map((variant) => ({ variant, pairs: pairsOf(variant) }))
  const byQuery = new Map<string, T | null>()
  for (const { variant, pairs } of all) {
    if (!usable || pairs.length === 0 || pairs.some((pair) => pair.includes(""))) continue
    const key = query(pairs)
    byQuery.set(key, byQuery.has(key) ? null : variant)
  }
  const readable = new Map<T, string>()
  for (const [key, variant] of byQuery) if (variant) readable.set(variant, key)

  return {
    /** Query of a variant, without `?`. */
    queryOf: (variant: T) => readable.get(variant) ?? query([["variant", variant.id]]),
    /** The variant an address asks for; naming only some options leads to the first one on sale. */
    find(params: URLSearchParams): T | undefined {
      const byId = variants.find((variant) => variant.id === params.get("variant"))
      if (byId || !usable) return byId
      const asked = [...names.values()].flatMap((name): [string, string][] => {
        const value = params.get(name)
        return value ? [[name, word(value)]] : []
      })
      if (asked.length === 0) return undefined
      const exact = byQuery.get(query(asked))
      if (exact) return exact
      const fitting = all
        .filter(({ pairs }) =>
          asked.every(([name, value]) =>
            pairs.some((pair) => pair[0] === name && pair[1] === value),
          ),
        )
        .map(({ variant }) => variant)
      return fitting.find((variant) => variant.inStock) ?? fitting[0]
    },
  }
}
