import { m } from "../../paraglide/messages.js"
import { type ProductDetail, variantLabel } from "./productFormState"

type Variant = ProductDetail["variants"][number]
type Options = ProductDetail["options"]
export type VariantGroup = { key: string; label: string; variants: Variant[] }

/** Variants whose option names, SKU or barcode contain every typed word. */
export function findVariants(variants: Variant[], options: Options, text: string): Variant[] {
  const words = text.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return variants.filter((variant) => {
    const line = [variantLabel(variant, options), variant.sku, variant.barcode]
      .join(" ")
      .toLocaleLowerCase()
    return words.every((word) => line.includes(word))
  })
}

/** One group per value of the option, in the option's order; one unnamed group without an option. */
export function groupVariants(
  variants: Variant[],
  options: Options,
  optionCode: string | null,
): VariantGroup[] {
  const option = options.find((item) => item.code === optionCode)
  if (!option) return [{ key: "", label: "", variants }]
  const chosen = (variant: Variant) =>
    variant.optionValues.find((entry) => entry.option === option.code)?.value
  const groups = option.values.map((value) => ({
    key: value.code,
    label: value.name,
    variants: variants.filter((variant) => chosen(variant) === value.code),
  }))
  const known = new Set(option.values.map((value) => value.code))
  const rest = variants.filter((variant) => !known.has(chosen(variant) ?? ""))
  return [...groups, { key: "", label: m.not_set(), variants: rest }].filter(
    (group) => group.variants.length > 0,
  )
}
