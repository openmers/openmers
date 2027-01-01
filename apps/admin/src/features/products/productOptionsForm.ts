import { m } from "../../paraglide/messages.js"
import type { CreateInput, ProductDetail } from "./productFormState"

/** Priced and counted right after the create, so it stays within one price request. */
export const MAX_NEW_VARIANTS = 100

/** An option while it is edited: its codes stay, whatever it is called meanwhile. */
export type OptionDraft = { code: string; name: string; values: { code: string; name: string }[] }
type Combination = NonNullable<CreateInput["variants"][number]["optionValues"]>

/** Stable key of a typed name; it lives in SKUs and URLs, the name is what shoppers read. */
export const codeOf = (name: string) => name.trim().toLocaleLowerCase("en").replace(/\s+/g, "-")

/** A key none of `taken` has: what was renamed keeps the one it was made with. */
export function freshCode(name: string, taken: readonly { code: string }[]): string {
  const code = codeOf(name)
  const free = (wanted: string) => !taken.some((item) => item.code === wanted)
  if (free(code)) return code
  let count = 2
  while (!free(`${code}-${count}`)) count++
  return `${code}-${count}`
}

/** The values in a typed or pasted text; a quoted one may hold commas. */
export const splitValues = (text: string) =>
  [...text.matchAll(/\s*"([^"]*)"\s*(?:,|$)|([^,]+)/g)].flatMap((match) => {
    const name = (match[1] ?? match[2] ?? "").trim()
    return name ? [name] : []
  })

const sameName = (a: string, b: string) => codeOf(a) === codeOf(b)

/** The option with these values at its end; those it already has are left out. */
export function withValues(option: OptionDraft, names: readonly string[]): OptionDraft {
  const values = [...option.values]
  for (const name of names) {
    if (values.some((value) => sameName(value.name, name))) continue
    values.push({ code: freshCode(name, values), name })
  }
  return { ...option, values }
}

/** The option with one value called anew, unless another one is called that already. */
export function withName(option: OptionDraft, code: string, name: string): OptionDraft {
  if (option.values.some((value) => value.code !== code && sameName(value.name, name))) {
    return option
  }
  return {
    ...option,
    values: option.values.map((value) => (value.code === code ? { code, name } : value)),
  }
}

/** What is stored, without the positions: the order of the list says them. */
export const toDrafts = (options: ProductDetail["options"]): OptionDraft[] =>
  options.map(({ code, name, values }) => ({
    code,
    name,
    values: values.map((value) => ({ code: value.code, name: value.name })),
  }))

/** Every combination of the option values, first option slowest; one empty one without options. */
export function combinations(options: readonly OptionDraft[]): Combination[] {
  return options.reduce<Combination[]>(
    (done, option) =>
      done.flatMap((combo) =>
        option.values.map((value) => [...combo, { option: option.code, value: value.code }]),
      ),
    [[]],
  )
}

/** A sentence for the merchant when the options cannot make variants, otherwise null. */
export function optionsProblem(options: readonly OptionDraft[]): string | null {
  if (options.some((option) => !option.name.trim())) return m.give_every_option_a_name_like_size()
  if (options.some((option) => option.values.length === 0)) {
    return m.give_every_option_at_least_one_value_like()
  }
  if (new Set(options.map((option) => codeOf(option.name))).size < options.length) {
    return m.two_options_have_the_same_name()
  }
  return tooMany(options)
}

/** Only the limit: options that are still being written have to be let through. */
export function tooMany(options: readonly OptionDraft[]): string | null {
  const count = options.reduce((total, option) => total * Math.max(option.values.length, 1), 1)
  return count > MAX_NEW_VARIANTS
    ? m.these_options_make_variants_is_the_most_at({ count, max: MAX_NEW_VARIANTS })
    : null
}
