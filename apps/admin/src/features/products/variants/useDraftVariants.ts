import { useState } from "react"
import { rpc } from "../../../lib/api"
import type { CreateInput, ProductDetail } from "../productFormState"
import { type OptionDraft, tooMany } from "../productOptionsForm"
import { type Target, useVariantCells } from "../useVariantCells"
import { buildVariantCreate } from "../variantFormState"
import { carryOver, draftVariants, toDetail, withFinalCodes } from "./draftVariants"
import type { VariantView } from "./ListHead"
import { useVariantDrafts } from "./useVariantDrafts"

const combination = (values: readonly { option: string; value: string }[]) =>
  values
    .map((entry) => `${entry.option}=${entry.value}`)
    .sort()
    .join("|")

/** The options and variants of a product that is not stored yet, with all that is typed for them. */
export function useDraftVariants() {
  const [options, setOptions] = useState<OptionDraft[]>([])
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  const [view, setView] = useState<VariantView>("table")
  const [picked, setPicked] = useState<string>()
  const detail = toDetail(options)
  const all = draftVariants(detail)
  const variants = all.filter((variant) => !removed.has(variant.publicId))
  const current = variants.find((variant) => variant.publicId === picked) ?? variants[0]
  const pick = (variantId: string) => {
    setPicked(variantId)
    setView("details")
  }
  const cells = useVariantCells(variants)
  const drafts = useVariantDrafts({ publicId: "", options: detail, variants }, pick)

  function change(next: OptionDraft[]): string | null {
    const refused = tooMany(next)
    if (refused) return refused
    const after = draftVariants(toDetail(next))
    const moves = carryOver(variants, after)
    drafts.carry(moves)
    cells.carry(moves)
    setOptions(next)
    // with every variant gone there would be nothing to sell
    if (after.every((variant) => removed.has(variant.publicId))) setRemoved(new Set())
    return null
  }

  /** What the product is created with; null when something typed has to be corrected first. */
  function build(): Pick<CreateInput, "options" | "variants"> | null {
    const final = withFinalCodes(detail)
    let wrong: string | undefined
    const built = variants.map((variant) => {
      const { values, facetValues, customFields } = drafts.draft(variant)
      const optionValues = finalValues(variant)
      const { variant: input, errors } = buildVariantCreate(
        { ...values, optionValues: Object.fromEntries(optionValues) },
        facetValues,
        final,
        customFields,
      )
      if (Object.keys(errors).length > 0) {
        drafts.refuse(variant, errors)
        wrong ??= variant.publicId
      }
      return input
    })
    if (wrong) pick(wrong)
    const priced = cells.check(variants.map((variant) => variant.publicId))
    if (wrong || !priced) return null
    return {
      options:
        final.length > 0
          ? final.map(({ code, name, values }) => ({
              code,
              name: name.trim(),
              values: values.map((value) => ({ code: value.code, name: value.name })),
            }))
          : undefined,
      variants: built,
    }
  }

  /** Pairs of an option and a value under the keys they are stored with. */
  function finalValues(variant: ProductDetail["variants"][number]): [string, string][] {
    const final = withFinalCodes(detail)
    return detail.flatMap((option, at) => {
      const code = variant.optionValues.find((entry) => entry.option === option.code)?.value
      const position = option.values.findIndex((value) => value.code === code)
      const stored = final[at]
      const value = stored?.values[position]
      return stored && value ? [[stored.code, value.code] as [string, string]] : []
    })
  }

  /** Writes prices and stock once the product is there; false when some of it was not written. */
  async function savePrices(publicId: string): Promise<boolean> {
    if (cells.untouched) return true
    const product = await rpc.admin.products.get({ publicId })
    const targets = variants.flatMap((variant): Target[] => {
      const key = combination(finalValues(variant).map(([option, value]) => ({ option, value })))
      const stored = product.variants.find((item) => combination(item.optionValues) === key)
      if (!stored) return []
      return [
        {
          from: variant.publicId,
          variantPublicId: stored.publicId,
          sku: stored.trackInventory ? stored.sku : null,
        },
      ]
    })
    return cells.saveAll(targets)
  }

  return {
    options,
    change,
    detail,
    variants,
    removed: all.length - variants.length,
    remove: (variantId: string) => setRemoved(new Set([...removed, variantId])),
    restore: () => setRemoved(new Set()),
    view,
    setView,
    current,
    pick,
    cells,
    drafts,
    build,
    savePrices,
  }
}

export type DraftVariants = ReturnType<typeof useDraftVariants>
