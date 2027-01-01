import { m } from "../../../paraglide/messages.js"
import { type ProductDetail, variantLabel } from "../productFormState"
import { codeOf, combinations, type OptionDraft } from "../productOptionsForm"
import type { VariantDetail } from "../variantFormState"
import { type Carry, NEW_VARIANT } from "./useVariantDrafts"

const BLANK: VariantDetail = {
  publicId: NEW_VARIANT,
  sku: "",
  barcode: null,
  taxCategoryCode: "standard",
  weight: null,
  length: null,
  width: null,
  height: null,
  trackInventory: true,
  allowBackorder: false,
  backorderFloor: null,
  minOrderQty: null,
  orderMultiple: null,
  fulfillmentType: "physical",
  giftCard: false,
  leadTimeDays: null,
  cost: null,
  costCurrency: null,
  originCountry: null,
  hsCode: null,
  unitMeasure: null,
  customFields: null,
  version: 0,
  optionValues: [],
  facetValues: [],
  channels: [],
  components: [],
}

/** Options in the shape a stored product has them; one without values makes no variants yet. */
export const toDetail = (options: readonly OptionDraft[]): ProductDetail["options"] =>
  options
    .filter((option) => option.values.length > 0)
    .map((option, position) => ({
      ...option,
      position,
      values: option.values.map((value, at) => ({ ...value, position: at })),
    }))

/** A variant for every combination, as if it were stored; its id says what it is made of. */
export function draftVariants(options: ProductDetail["options"]): VariantDetail[] {
  return combinations(options).map((optionValues) => {
    const variant = { ...BLANK, optionValues }
    return {
      ...variant,
      publicId: [
        NEW_VARIANT,
        ...optionValues.map((entry) => encodeURIComponent(`${entry.option}=${entry.value}`)),
      ].join("|"),
      // says which one it is until it has a code
      sku: variantLabel(variant, options) || m.new_product(),
    }
  })
}

/**
 * What the variants that come in take over. The first one that fits an old one that goes takes its
 * place; the others start with the same price and details.
 */
export function carryOver(
  before: readonly VariantDetail[],
  after: readonly VariantDetail[],
): Carry[] {
  const stays = new Set(after.map((variant) => variant.publicId))
  const replaced = new Set<string>()
  const fits = (old: VariantDetail, next: VariantDetail) =>
    old.optionValues.every((entry) => {
      const now = next.optionValues.find((item) => item.option === entry.option)
      return !now || now.value === entry.value
    })
  return after.flatMap((to) => {
    if (before.some((old) => old.publicId === to.publicId)) return []
    const match = before.find((old) => fits(old, to))
    const from = match ?? before[0]
    if (!from) return []
    const whole = match !== undefined && !stays.has(from.publicId) && !replaced.has(from.publicId)
    if (whole) replaced.add(from.publicId)
    return [{ from: from.publicId, to, whole }]
  })
}

/** The options with the keys their last names give, in the same order. */
export const withFinalCodes = (options: ProductDetail["options"]): ProductDetail["options"] =>
  options.map((option) => ({
    ...option,
    code: codeOf(option.name),
    values: option.values.map((value) => ({ ...value, code: codeOf(value.name) })),
  }))
