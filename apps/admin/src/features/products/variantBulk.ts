import { toMinorUnits } from "../prices/money"
import type { VariantDetail, VariantPatch } from "./variantFormState"

/** Texts as typed; an empty one leaves that field of the variants as it is. */
export type BulkValues = {
  price: string
  before: string
  cost: string
  weight: string
  taxCategoryCode: string
  originCountry: string
  hsCode: string
  /** "" = leave, else "yes" or "no". */
  trackInventory: string
  allowBackorder: string
}

export const emptyBulk: BulkValues = {
  price: "",
  before: "",
  cost: "",
  weight: "",
  taxCategoryCode: "",
  originCountry: "",
  hsCode: "",
  trackInventory: "",
  allowBackorder: "",
}

const flag = (value: string) => (value === "" ? undefined : value === "yes")

/** Only the filled fields; a gift card keeps being untracked. */
export function bulkPatch(values: BulkValues, variant: Pick<VariantDetail, "giftCard">) {
  const track = variant.giftCard ? undefined : flag(values.trackInventory)
  const all: VariantPatch = {
    cost: values.cost ? Number(values.cost) : undefined,
    weight: values.weight ? Number(values.weight) : undefined,
    taxCategoryCode: values.taxCategoryCode || undefined,
    originCountry: values.originCountry || undefined,
    hsCode: values.hsCode.trim() || undefined,
    trackInventory: track,
    allowBackorder: flag(values.allowBackorder),
  }
  return Object.fromEntries(
    Object.entries(all).filter(([, value]) => value !== undefined),
  ) as VariantPatch
}

/** The typed amounts in minor units; `null` = not a price. */
export function bulkPrice(values: BulkValues, currency: string) {
  const read = (text: string) => (text.trim() ? toMinorUnits(text, currency) : undefined)
  return { amount: read(values.price), before: read(values.before) }
}
