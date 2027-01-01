import { type ContractClient, type contract, productCreateInputSchema } from "@openmers/contract"
import { RpcError } from "@openmers/contract/client"
import type { MeasureUnit } from "@openmers/contract/unitMeasure"
import { toApiError } from "../../lib/apiError"
import type { FacetValueRef } from "../facets/facetsForm"
import type { ProductDetail } from "./productFormState"

type Client = ContractClient<typeof contract>
export type VariantDetail = ProductDetail["variants"][number]
export type VariantOption = ProductDetail["options"][number]
export type TaxCategory = { code: string; name: string }
export type VariantCreatePayload = Parameters<
  Client["admin"]["products"]["variants"]["create"]
>[0]["variant"]
export type VariantPatch = Parameters<Client["admin"]["products"]["variants"]["update"]>[0]["patch"]

// The contract's own variant rules, taken from the product create schema so client and server cannot drift.
const variantInputSchema = productCreateInputSchema.shape.variants.element
const variantPatchSchema = variantInputSchema.partial()

export type VariantFormValues = {
  sku: string
  taxCategoryCode: string
  barcode: string
  weight: string
  length: string
  width: string
  height: string
  trackInventory: boolean
  allowBackorder: boolean
  backorderFloor: string
  minOrderQty: string
  orderMultiple: string
  fulfillmentType: "physical" | "digital" | "gift_card"
  leadTimeDays: string
  /** Minor units of `costCurrency`; sent only when typed, or another channel's cost would change. */
  cost: string
  costCurrency: string
  costTouched: boolean
  originCountry: string
  hsCode: string
  /** What one piece contains, e.g. 750 ml priced per 1 l; empty quantity = no unit price. */
  measure: { quantity: string; unit: MeasureUnit; perQuantity: string; perUnit: MeasureUnit }
  /** `option code -> value code`; the server checks the combination is complete and unique. */
  optionValues: Record<string, string>
}
export type VariantField = keyof VariantFormValues | "form"
export type VariantErrors = Partial<Record<VariantField, string>>

export const emptyVariant: VariantFormValues = {
  sku: "",
  taxCategoryCode: "",
  barcode: "",
  weight: "",
  length: "",
  width: "",
  height: "",
  trackInventory: true,
  allowBackorder: false,
  backorderFloor: "",
  minOrderQty: "",
  orderMultiple: "",
  fulfillmentType: "physical",
  leadTimeDays: "",
  cost: "",
  costCurrency: "",
  costTouched: false,
  originCountry: "",
  hsCode: "",
  measure: { quantity: "", unit: "ml", perQuantity: "1", perUnit: "l" },
  optionValues: {},
}

const text = (value: number | null | undefined) => (value == null ? "" : String(value))
const textOrNull = (value: string) => (value.trim() === "" ? null : value.trim())
// Decimals pass through so the contract's int rule flags the field instead of silently truncating.
const intOrNull = (value: string) => {
  const parsed = value.trim() === "" ? Number.NaN : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/** Loads a stored variant into editable strings; create falls back to the first tax category. */
export function toVariantValues(
  variant: VariantDetail | undefined,
  taxCategoryCode = "",
): VariantFormValues {
  if (!variant) return { ...emptyVariant, taxCategoryCode }
  return {
    sku: variant.sku,
    taxCategoryCode: variant.taxCategoryCode,
    barcode: variant.barcode ?? "",
    weight: text(variant.weight),
    length: text(variant.length),
    width: text(variant.width),
    height: text(variant.height),
    trackInventory: variant.trackInventory,
    allowBackorder: variant.allowBackorder,
    backorderFloor: text(variant.backorderFloor),
    minOrderQty: text(variant.minOrderQty),
    orderMultiple: text(variant.orderMultiple),
    fulfillmentType: variant.giftCard ? "gift_card" : variant.fulfillmentType,
    leadTimeDays: text(variant.leadTimeDays),
    cost: text(variant.cost),
    costCurrency: variant.costCurrency ?? "",
    costTouched: false,
    originCountry: variant.originCountry ?? "",
    hsCode: variant.hsCode ?? "",
    measure: variant.unitMeasure
      ? {
          quantity: String(variant.unitMeasure.quantity),
          unit: variant.unitMeasure.unit as MeasureUnit,
          perQuantity: String(variant.unitMeasure.perQuantity),
          perUnit: variant.unitMeasure.perUnit as MeasureUnit,
        }
      : emptyVariant.measure,
    optionValues: Object.fromEntries(
      variant.optionValues.map((entry) => [entry.option, entry.value]),
    ),
  }
}

/** Fields shared by create and patch; `optionValues` is resolved against the product options. */
function editable(values: VariantFormValues) {
  const giftCard = values.fulfillmentType === "gift_card"
  return {
    sku: values.sku.trim(),
    taxCategoryCode: values.taxCategoryCode,
    barcode: textOrNull(values.barcode),
    weight: intOrNull(values.weight),
    length: intOrNull(values.length),
    width: intOrNull(values.width),
    height: intOrNull(values.height),
    trackInventory: giftCard ? false : values.trackInventory,
    allowBackorder: values.allowBackorder,
    backorderFloor: intOrNull(values.backorderFloor),
    minOrderQty: intOrNull(values.minOrderQty),
    orderMultiple: intOrNull(values.orderMultiple),
    fulfillmentType:
      values.fulfillmentType === "physical" ? ("physical" as const) : ("digital" as const),
    giftCard,
    leadTimeDays: intOrNull(values.leadTimeDays),
    ...(values.costTouched ? { cost: intOrNull(values.cost) } : {}),
    originCountry: textOrNull(values.originCountry),
    hsCode: textOrNull(values.hsCode),
    unitMeasure: values.measure.quantity.trim()
      ? {
          ...values.measure,
          quantity: Number(values.measure.quantity.replace(",", ".")),
          perQuantity: Number(values.measure.perQuantity),
        }
      : null,
  }
}

function optionValues(values: VariantFormValues, options: VariantOption[]) {
  return options.flatMap((option) => {
    const value = values.optionValues[option.code]
    return value ? [{ option: option.code, value }] : []
  })
}

const fieldNames = new Set<string>(Object.keys(emptyVariant))

/** Zod issues → one message per field; a nested issue (options/facets) lands on the form. */
function collect(issues: { path: PropertyKey[]; message: string }[]): VariantErrors {
  const errors: VariantErrors = {}
  for (const issue of issues) {
    const last = issue.path[0] === "unitMeasure" ? "measure" : issue.path.at(-1)
    const key = typeof last === "string" && fieldNames.has(last) ? (last as VariantField) : "form"
    errors[key] ??= issue.message
  }
  return errors
}

export function buildVariantCreate(
  values: VariantFormValues,
  facetValues: FacetValueRef[],
  options: VariantOption[],
  customFields?: Record<string, unknown>,
): { variant: VariantCreatePayload; errors: VariantErrors } {
  const variant = {
    ...editable(values),
    // without a typed one the server makes it from the title
    sku: values.sku.trim() || undefined,
    optionValues: optionValues(values, options),
    facetValues,
    customFields,
  }
  const result = variantInputSchema.safeParse(variant)
  return { variant, errors: result.success ? {} : collect(result.error.issues) }
}

export function buildVariantUpdate(
  values: VariantFormValues,
  facetValues: FacetValueRef[],
  options: VariantOption[],
  customFields?: Record<string, unknown>,
): { patch: VariantPatch; errors: VariantErrors } {
  // A product without options keeps its (empty) combination untouched.
  const combination = options.length > 0 ? { optionValues: optionValues(values, options) } : {}
  const patch = { ...editable(values), ...combination, facetValues, customFields }
  const result = variantPatchSchema.safeParse(patch)
  return { patch, errors: result.success ? {} : collect(result.error.issues) }
}

/** Domain refusals (last variant, stale version) carry a precise sentence worth showing verbatim. */
export function variantErrorMessage(error: unknown): string {
  const fallback = toApiError(error)
  const domain =
    fallback.code === "CONFLICT" ||
    fallback.code === "INVALID_INPUT" ||
    fallback.code === "NOT_FOUND"
  return error instanceof RpcError && domain && error.message ? error.message : fallback.message
}
