import { assertOptionCombinations } from "./assertOptionCombinations"
import type { ProductDetail } from "./queries/getProduct"
import { CatalogError, type ProductOptionInput } from "./types"

type Entry = { option: string; value: string }

/** Most combinations one call may create. */
export const MAX_MISSING_VARIANTS = 100

const comboKey = (entries: readonly Entry[]) =>
  entries
    .map((entry) => `${entry.option}=${entry.value}`)
    .sort()
    .join("|")

/**
 * Checks a new option list against the variants on sale: a value in use stays, and dropping an option
 * may not leave two variants the same. A new option puts every existing variant on its first value.
 * Returns the combinations no variant carries yet.
 */
export function planOptions(
  product: Pick<ProductDetail, "options" | "variants">,
  options: readonly ProductOptionInput[],
): Entry[][] {
  assertOptionCombinations(options, [])
  const stored = new Map(product.options.map((option) => [option.code, option]))
  for (const option of options) {
    const kept = new Set(option.values.map((value) => value.code))
    for (const value of stored.get(option.code)?.values ?? []) {
      const used = product.variants.some((variant) =>
        variant.optionValues.some((e) => e.option === option.code && e.value === value.code),
      )
      if (used && !kept.has(value.code)) {
        throw new CatalogError(
          "INVALID_INPUT",
          `variants still use ${value.name}; remove those variants first`,
        )
      }
    }
  }
  const carried = new Set<string>()
  for (const variant of product.variants) {
    const entries = options.map((option) => ({
      option: option.code,
      value:
        variant.optionValues.find((entry) => entry.option === option.code)?.value ??
        (option.values[0]?.code as string),
    }))
    const key = comboKey(entries)
    if (carried.has(key)) {
      throw new CatalogError(
        "INVALID_INPUT",
        "without this option several variants would be the same; remove the extra variants first",
      )
    }
    carried.add(key)
  }
  let combos: Entry[][] = [[]]
  for (const option of options) {
    combos = combos.flatMap((combo) =>
      option.values.map((value) => [...combo, { option: option.code, value: value.code }]),
    )
    if (combos.length > 5000) throw new CatalogError("INVALID_INPUT", "too many combinations")
  }
  return combos.filter((combo) => !carried.has(comboKey(combo)))
}
