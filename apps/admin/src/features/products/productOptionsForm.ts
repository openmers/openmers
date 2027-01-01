import { m } from "../../paraglide/messages.js"
import type { CreateInput, ProductDetail } from "./productFormState"

/** One option as typed: its name and the comma-separated values; `"1,5 L"` keeps its comma. */
export type OptionValues = {
  name: string
  values: string
  /** Set for an option the product already has, so a new name renames it. */
  code?: string
}

/** Priced and counted right after the create, so it stays within one price request. */
export const MAX_NEW_VARIANTS = 100

type Option = NonNullable<CreateInput["options"]>[number]
type Combination = NonNullable<CreateInput["variants"][number]["optionValues"]>

/** Stable key of a typed name; it lives in SKUs and URLs, the name is what shoppers read. */
export const codeOf = (name: string) => name.trim().toLocaleLowerCase("en").replace(/\s+/g, "-")

/** A value as it is written in the comma-separated text. */
export const quoted = (name: string) => (name.includes(",") ? `"${name}"` : name)

/** The typed values; a quoted one may hold commas. */
export const splitValues = (text: string) =>
  [...text.matchAll(/\s*"([^"]*)"\s*(?:,|$)|([^,]+)/g)].map((match) =>
    (match[1] ?? match[2] ?? "").trim(),
  )

/** Stored options as editable rows. */
export function toOptionRows(options: ProductDetail["options"]): OptionValues[] {
  return options.map((option) => ({
    code: option.code,
    name: option.name,
    values: option.values.map((value) => quoted(value.name)).join(", "),
  }))
}

/**
 * Typed rows → contract options; blank rows and repeated values are dropped. A value that `stored`
 * already has under that name keeps its code.
 */
export function toOptions(
  rows: readonly OptionValues[],
  stored: ProductDetail["options"] = [],
): Option[] {
  return rows.flatMap((row) => {
    const known = stored.find((option) => option.code === row.code)?.values ?? []
    const values = new Map<string, string>()
    for (const name of splitValues(row.values)) {
      const code = known.find((item) => item.name === name)?.code ?? codeOf(name)
      if (name && !values.has(code)) values.set(code, name)
    }
    if (!row.name.trim() && values.size === 0) return []
    return [
      {
        code: row.code ?? codeOf(row.name),
        name: row.name.trim(),
        values: [...values].map(([code, name]) => ({ code, name })),
      },
    ]
  })
}

/** Every combination of the option values, first option slowest; one empty one without options. */
export function combinations(options: readonly Option[]): Combination[] {
  return options.reduce<Combination[]>(
    (done, option) =>
      done.flatMap((combo) =>
        option.values.map((value) => [...combo, { option: option.code, value: value.code }]),
      ),
    [[]],
  )
}

/** A sentence for the merchant when the rows cannot make variants, otherwise null. */
export function optionsProblem(options: readonly Option[]): string | null {
  if (options.some((option) => !option.name)) return m.give_every_option_a_name_like_size()
  if (options.some((option) => option.values.length === 0)) {
    return m.give_every_option_at_least_one_value_like()
  }
  if (new Set(options.map((option) => option.code)).size < options.length) {
    return m.two_options_have_the_same_name()
  }
  const count = options.reduce((total, option) => total * option.values.length, 1)
  return count > MAX_NEW_VARIANTS
    ? m.these_options_make_variants_is_the_most_at({ count, max: MAX_NEW_VARIANTS })
    : null
}

/** What creating the product with these rows will do; undefined while the rows are not complete. */
export function newVariantsHint(rows: readonly OptionValues[]): string | undefined {
  const options = toOptions(rows)
  if (options.length === 0 || optionsProblem(options)) return undefined
  const count = combinations(options).length
  return m.variants_will_be_created_with_the_price_and({ count })
}
