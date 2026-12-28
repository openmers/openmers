import type { ProductModel, VariantModel } from "./present"
import { variantAddresses } from "./variantAddress"

export type PickerValue = { name: string; href: string; selected: boolean; inStock: boolean }
export type PickerGroup = { name: string; values: PickerValue[] }

/**
 * The variant on show and a link per option value. The choice lives in the address
 * (`?color=red&size=m`), so it works without a script, survives a reload and can be shared. Without
 * a valid one the first variant in stock is shown.
 */
export function pickVariant(
  product: Pick<ProductModel, "variants" | "options">,
  params: URLSearchParams,
): {
  /** The variant the address names; none on the plain address of the product. */
  asked: VariantModel | undefined
  current: VariantModel | undefined
  groups: PickerGroup[]
} {
  const { variants, options } = product
  const addresses = variantAddresses(
    variants,
    options.map((option) => option.code),
  )
  const asked = variants.length > 1 ? addresses.find(params) : undefined
  const current = asked ?? variants.find((variant) => variant.inStock) ?? variants[0]
  if (!current || variants.length < 2) return { asked, current, groups: [] }
  const value = (name: string, target: VariantModel, selected: boolean): PickerValue => ({
    name,
    href: `?${addresses.queryOf(target)}#options`,
    selected,
    inStock: target.inStock,
  })
  if (options.length === 0) {
    const values = variants.map((variant) => value(variant.label, variant, variant === current))
    return { asked, current, groups: [{ name: "", values }] }
  }
  const groups = options.map((option) => ({
    name: option.name,
    values: option.values.flatMap((item) => {
      const having = variants.filter((variant) => variant.options[option.code] === item.code)
      // The same choice in the other options when it exists, else the nearest thing on sale.
      const target =
        having.find((variant) =>
          options.every(
            (other) =>
              other === option || variant.options[other.code] === current.options[other.code],
          ),
        ) ??
        having.find((variant) => variant.inStock) ??
        having[0]
      return target ? [value(item.name, target, current.options[option.code] === item.code)] : []
    }),
  }))
  return { asked, current, groups }
}
