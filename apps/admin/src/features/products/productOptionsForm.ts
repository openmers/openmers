import type { CreateInput } from "./productFormState"

/** One option as typed: its name and the comma-separated values. */
export type OptionValues = { name: string; values: string }

/** Priced and counted right after the create, so it stays within one price request. */
export const MAX_NEW_VARIANTS = 100

type Option = NonNullable<CreateInput["options"]>[number]
type Combination = NonNullable<CreateInput["variants"][number]["optionValues"]>

/** Stable key of a typed name; it lives in SKUs and URLs, the name is what shoppers read. */
const codeOf = (name: string) => name.trim().toLocaleLowerCase("en").replace(/\s+/g, "-")

/** Typed rows → contract options; blank rows and repeated values are dropped. */
export function toOptions(rows: readonly OptionValues[]): Option[] {
  return rows.flatMap((row) => {
    const values = new Map<string, string>()
    for (const value of row.values.split(",")) {
      if (value.trim() && !values.has(codeOf(value))) values.set(codeOf(value), value.trim())
    }
    if (!row.name.trim() && values.size === 0) return []
    return [
      {
        code: codeOf(row.name),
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
  if (options.some((option) => !option.name)) return "Give every option a name, like Size."
  if (options.some((option) => option.values.length === 0)) {
    return "Give every option at least one value, like Small, Medium."
  }
  if (new Set(options.map((option) => option.code)).size < options.length) {
    return "Two options have the same name."
  }
  const count = options.reduce((total, option) => total * option.values.length, 1)
  return count > MAX_NEW_VARIANTS
    ? `These options make ${count} variants; ${MAX_NEW_VARIANTS} is the most at once.`
    : null
}
