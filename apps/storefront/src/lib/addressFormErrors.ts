import type { CheckoutFields } from "@openmers/contract"
import { m } from "../paraglide/messages.js"
import {
  ADDRESS_FORM_FIELDS,
  type AddressFormField,
  type AddressFormModel,
} from "./accountAddresses"
import type { CheckoutAddressModel } from "./checkoutView"

// Field-level error wiring shared by the storefront address forms. Element ids derive from the
// field name so an input and its error text stay in sync without per-field markup knowledge.

export const REQUIRED_MESSAGE = "This field is required."
export const TAX_ID_MESSAGE = "Enter a valid tax number."
export const EMAIL_MESSAGE = "Enter your email address."

/** Id of the element that carries a field's error text. */
export function fieldErrorId(name: string): string {
  return `${name}-error`
}

/** aria-invalid + aria-describedby for a field with an error; empty for a clean field. */
export function fieldErrorAria(
  name: string,
  message: string | null | undefined,
): Record<string, string> {
  if (!message) return {}
  return { "aria-invalid": "true", "aria-describedby": fieldErrorId(name) }
}

type Rule = { max: number; pattern?: RegExp; patternMessage?: string }

const RULES: Record<keyof CheckoutAddressModel | "label", Rule> = {
  label: { max: 50 },
  firstName: { max: 100 },
  lastName: { max: 100 },
  company: { max: 200 },
  addressLine1: { max: 200 },
  addressLine2: { max: 200 },
  city: { max: 100 },
  region: { max: 100 },
  district: { max: 100 },
  postalCode: {
    max: 12,
    pattern: /^[A-Za-z0-9][A-Za-z0-9 -]{1,10}[A-Za-z0-9]$/,
    patternMessage: "Enter a valid postal code.",
  },
  country: { max: 2, pattern: /^[A-Za-z]{2}$/, patternMessage: "Enter a two-letter country code." },
  // the API reads a local number with the country; 7 to 15 digits is all that is checked here
  phone: {
    max: 32,
    pattern: /^\+?[\s().\-/]*(\d[\s().\-/]*){7,15}$/,
    patternMessage: "Enter a valid phone number.",
  },
  taxId: { max: 50 },
  taxIdType: { max: 30 },
}

function baseName(name: string): string {
  return name.startsWith("billing_") ? name.slice("billing_".length) : name
}

function fieldMessage(name: string, raw: string | undefined, required: boolean): string | null {
  const value = (raw ?? "").trim()
  if (value === "") return required ? REQUIRED_MESSAGE : null
  const rule = RULES[baseName(name) as keyof typeof RULES]
  if (!rule) return null
  if (rule.pattern && !rule.pattern.test(value)) return rule.patternMessage ?? "Invalid value."
  return value.length > rule.max ? m.use_at_most_characters({ count: rule.max }) : null
}

/** The API checks the number itself; when nothing else is wrong, that is what it refused. */
function orTaxId(errors: Record<string, string>, prefix: string, taxId: string | undefined) {
  if (Object.keys(errors).length === 0 && taxId?.trim()) errors[`${prefix}taxId`] = TAX_ID_MESSAGE
  return errors
}

const ACCOUNT_REQUIRED: readonly AddressFormField[] = ["addressLine1", "city", "country"]

/** Address book: `?error=invalid` marks every required field that is missing or malformed. */
export function accountAddressFieldErrors(
  code: string | null,
  form: Partial<AddressFormModel>,
): Partial<Record<AddressFormField, string>> {
  if (code !== "invalid") return {}
  const errors: Partial<Record<AddressFormField, string>> = {}
  for (const name of ADDRESS_FORM_FIELDS) {
    const message = fieldMessage(name, form[name], ACCOUNT_REQUIRED.includes(name))
    if (message) errors[name] = message
  }
  return orTaxId(errors, "", form.taxId)
}

const CONFIGURABLE: Partial<Record<keyof CheckoutFields, keyof CheckoutAddressModel>> = {
  company: "company",
  addressLine2: "addressLine2",
  phone: "phone",
  district: "district",
  state: "region",
  postalCode: "postalCode",
  taxId: "taxId",
}

const REQUIRED_SHIPPING: readonly (keyof CheckoutAddressModel)[] = [
  "addressLine1",
  "city",
  "country",
]

function configurableEntries(fields: CheckoutFields) {
  return Object.entries(CONFIGURABLE).map(([option, name]) => ({
    name,
    mode: fields[option as keyof CheckoutFields],
  })) as { name: keyof CheckoutAddressModel; mode: CheckoutFields[keyof CheckoutFields] }[]
}

/** Required shipping address fields: fixed ones plus the options the channel made required. */
export function checkoutRequiredFields(fields: CheckoutFields): (keyof CheckoutAddressModel)[] {
  const extra = configurableEntries(fields)
    .filter((entry) => entry.mode === "required")
    .map((entry) => entry.name)
  return [...new Set([...REQUIRED_SHIPPING, ...extra])]
}

export type CheckoutAddressForm = {
  address: CheckoutAddressModel
  billing: CheckoutAddressModel
  fields: CheckoutFields
}

function validateSection(
  values: CheckoutAddressModel,
  required: readonly (keyof CheckoutAddressModel)[],
  hidden: ReadonlySet<keyof CheckoutAddressModel>,
  prefix: string,
): Record<string, string> {
  const errors: Record<string, string> = {}
  const present = Object.keys(values) as (keyof CheckoutAddressModel)[]
  for (const name of new Set([...required, ...present])) {
    if (hidden.has(name)) continue
    const message = fieldMessage(name, values[name], required.includes(name))
    if (message) errors[`${prefix}${name}`] = message
  }
  return errors
}

/**
 * True when an API `INVALID_INPUT` on setAddress is the billing section's fault: shipping passes the
 * same field rules the page shows (plus the required fields named in the error) and billing fails them.
 */
export function blamesBillingAddress(
  shipping: Record<string, string | undefined>,
  billing: Record<string, string | undefined>,
  message: string,
): boolean {
  if (message.includes("invalid tax id")) return !shipping.taxId
  const missing = /required checkout field missing: (.+)/.exec(message)?.[1]?.split(", ") ?? []
  const required = [
    ...REQUIRED_SHIPPING,
    ...missing.map(
      (name) => CONFIGURABLE[name as keyof CheckoutFields] ?? (name as keyof CheckoutAddressModel),
    ),
  ]
  const failing = (values: Record<string, string | undefined>) =>
    Object.keys(validateSection(values as CheckoutAddressModel, required, new Set(), "")).length > 0
  return !failing(shipping) && failing(billing)
}

/** Checkout address step: maps `?error=` codes to the fields that failed validation. */
export function checkoutAddressFieldErrors(
  code: string | null,
  form: CheckoutAddressForm | null,
): Record<string, string> {
  if (!code || !form) return {}
  if (code === "email_required") return { email: EMAIL_MESSAGE }
  if (code === "email_invalid") return { email: "Enter a valid email address." }
  const prefix = code === "billing_invalid" ? "billing_" : code === "address_invalid" ? "" : null
  if (prefix === null) return {}
  const hidden = new Set(
    configurableEntries(form.fields)
      .filter((entry) => entry.mode === "hidden")
      .map((entry) => entry.name),
  )
  const values = prefix ? form.billing : form.address
  const errors = validateSection(values, checkoutRequiredFields(form.fields), hidden, prefix)
  return orTaxId(errors, prefix, hidden.has("taxId") ? "" : values.taxId)
}
