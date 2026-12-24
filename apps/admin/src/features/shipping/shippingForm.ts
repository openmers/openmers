import type { ContractClient, contract } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"
import {
  type CalcForm,
  calculatorToForm,
  emptyCalculatorArgs,
  findCalculator,
  parseCalculatorArgs,
} from "./shippingCalculators"
import { limitsToForm, parseLimits } from "./shippingLimits"

type Client = ContractClient<typeof contract>
export type ShippingMethodDetail = Awaited<ReturnType<Client["admin"]["shippingMethods"]["get"]>>
export type ShippingMethodListItem = Awaited<
  ReturnType<Client["admin"]["shippingMethods"]["list"]>
>["items"][number]
export type CreateInput = Parameters<Client["admin"]["shippingMethods"]["create"]>[0]
export type UpdateInput = Parameters<Client["admin"]["shippingMethods"]["update"]>[0]

export type ShippingFormValues = {
  name: string
  description: string
  /** Postal codes separated by commas or lines; empty means the whole zone. */
  postalCodes: string
  /** Least order amount in minor units, as `parseMinor` text. */
  minOrder: string
  /** Zone `public_id`; empty means everywhere. */
  zoneId: string
  taxCategoryCode: string
  /** Pickup location `public_id`; empty means not pickup. */
  pickupLocationId: string
  calculatorCode: string
  calculator: CalcForm
  /** Extra argument sets by currency code (`calculatorArgs.currencies`). */
  currencyCalculators: Record<string, CalcForm>
  channelIds: string[]
}

export type ShippingField =
  | "name"
  | "zoneId"
  | "taxCategoryCode"
  | "pickupLocationId"
  | "calculator"
  | "limits"
  | "channelIds"
export type FieldErrors = Partial<Record<ShippingField | "form", string>>

const defaultCalculator = findCalculator("flat")

export const emptyShipping: ShippingFormValues = {
  name: "",
  description: "",
  postalCodes: "",
  minOrder: "",
  zoneId: "",
  taxCategoryCode: "standard",
  pickupLocationId: "",
  calculatorCode: "flat",
  calculator: defaultCalculator ? emptyCalculatorArgs(defaultCalculator) : {},
  currencyCalculators: {},
  channelIds: [],
}

function currencyForms(method: ShippingMethodDetail): Record<string, CalcForm> {
  const stored = (method.calculatorArgs.currencies ?? {}) as Record<string, Record<string, unknown>>
  return Object.fromEntries(
    Object.entries(stored).map(([code, args]) => [
      code,
      calculatorToForm(method.calculatorCode, args),
    ]),
  )
}

export function toValues(method: ShippingMethodDetail): ShippingFormValues {
  return {
    name: method.name,
    description: method.description ?? "",
    ...limitsToForm(method),
    zoneId: method.zoneId ?? "",
    taxCategoryCode: method.taxCategoryCode,
    pickupLocationId: method.pickupLocationId ?? "",
    calculatorCode: method.calculatorCode,
    calculator: calculatorToForm(method.calculatorCode, method.calculatorArgs),
    currencyCalculators: currencyForms(method),
    channelIds: [...method.channelIds],
  }
}

const orNull = (value: string) => (value.trim() === "" ? null : value.trim())

function checkPublicId(raw: string, key: ShippingField, errors: FieldErrors) {
  const value = raw.trim()
  if (value !== "" && value.length > 64) {
    errors[key] = m.must_be_at_most_64_characters()
  }
}

/** Validates the form against the contract's shipping method schemas (the API validates again). */
function validate(values: ShippingFormValues, errors: FieldErrors) {
  const name = values.name.trim()
  if (name === "") errors.name = m.name_is_required()
  else if (name.length > 200) errors.name = m.name_must_be_at_most_200_characters()
  const taxCategoryCode = values.taxCategoryCode.trim()
  if (taxCategoryCode === "") errors.taxCategoryCode = m.tax_category_is_required()
  else if (taxCategoryCode.length > 100) {
    errors.taxCategoryCode = m.tax_category_must_be_at_most_100_characters()
  }
  checkPublicId(values.zoneId, "zoneId", errors)
  checkPublicId(values.pickupLocationId, "pickupLocationId", errors)
}

/** Parses the selected calculator; its error is keyed to the calculator section. */
function calculatorArgs(values: ShippingFormValues, errors: FieldErrors): Record<string, unknown> {
  const def = findCalculator(values.calculatorCode)
  if (!def) {
    errors.calculator = m.choose_a_calculator()
    return {}
  }
  const parsed = parseCalculatorArgs(def, values.calculator)
  if (parsed.error) errors.calculator = parsed.error
  const currencies: Record<string, unknown> = {}
  for (const [code, form] of Object.entries(values.currencyCalculators)) {
    const extra = parseCalculatorArgs(def, form)
    if (extra.error) errors.calculator ??= `${code}: ${extra.error}`
    currencies[code] = extra.args
  }
  const args = parsed.args ?? {}
  return Object.keys(currencies).length > 0 ? { ...args, currencies } : args
}

function toPatch(values: ShippingFormValues, args: Record<string, unknown>) {
  return {
    name: values.name.trim(),
    description: orNull(values.description),
    zoneId: orNull(values.zoneId),
    calculatorCode: values.calculatorCode,
    calculatorArgs: args,
    taxCategoryCode: values.taxCategoryCode.trim(),
    pickupLocationId: orNull(values.pickupLocationId),
  }
}

/** Builds and validates a create payload; errors are keyed to form fields. */
export function buildCreate(values: ShippingFormValues): {
  input: CreateInput
  errors: FieldErrors
} {
  const errors: FieldErrors = {}
  validate(values, errors)
  const args = calculatorArgs(values, errors)
  return { input: { ...toPatch(values, args), ...parseLimits(values, errors, false) }, errors }
}

/** Builds and validates an update patch; the checker of an app is left as it is. */
export function buildUpdate(
  base: ShippingMethodDetail,
  values: ShippingFormValues,
): { input: UpdateInput; errors: FieldErrors } {
  const errors: FieldErrors = {}
  validate(values, errors)
  const args = calculatorArgs(values, errors)
  const own = base.checkerCode === null || base.checkerCode === "limits"
  const limits = own ? parseLimits(values, errors, base.checkerCode !== null) : {}
  return {
    input: { publicId: base.publicId, patch: { ...toPatch(values, args), ...limits } },
    errors,
  }
}
