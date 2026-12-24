import { m } from "../../paraglide/messages.js"
export const companyAddressTypes = ["shipping", "billing"] as const
export type CompanyAddressType = (typeof companyAddressTypes)[number]

export const companyAddressTypeLabel: Record<CompanyAddressType, string> = {
  shipping: m.shipping(),
  billing: m.billing(),
}

export type CompanyAddress = {
  id: string
  type: CompanyAddressType
  label: string | null
  contactName: string | null
  addressLine1: string
  addressLine2: string | null
  city: string
  region: string | null
  district: string | null
  postalCode: string | null
  country: string
  phone: string | null
  createdAt: number
  updatedAt: number
}

export type CompanyAddressFormValues = {
  type: CompanyAddressType
  label: string
  contactName: string
  addressLine1: string
  addressLine2: string
  city: string
  region: string
  district: string
  postalCode: string
  country: string
  phone: string
}
export type CompanyAddressField = keyof CompanyAddressFormValues
export type CompanyAddressErrors = Partial<Record<CompanyAddressField | "form", string>>

export type CompanyAddressInput = {
  type: CompanyAddressType
  label?: string
  contactName?: string
  addressLine1: string
  addressLine2?: string
  city: string
  region?: string
  district?: string
  postalCode?: string
  country: string
  phone?: string
}

export const emptyCompanyAddress: CompanyAddressFormValues = {
  type: "shipping",
  label: "",
  contactName: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  region: "",
  district: "",
  postalCode: "",
  country: "",
  phone: "",
}

export function toCompanyAddressValues(address: CompanyAddress): CompanyAddressFormValues {
  return {
    type: address.type,
    label: address.label ?? "",
    contactName: address.contactName ?? "",
    addressLine1: address.addressLine1,
    addressLine2: address.addressLine2 ?? "",
    city: address.city,
    region: address.region ?? "",
    district: address.district ?? "",
    postalCode: address.postalCode ?? "",
    country: address.country,
    phone: address.phone ?? "",
  }
}

const trimmed = (value: string) => value.trim()
const orUndefined = (value: string) => (trimmed(value) === "" ? undefined : trimmed(value))
const POSTAL_CODE = /^[A-Za-z0-9][A-Za-z0-9 -]{1,10}[A-Za-z0-9]$/
const PHONE = /^\+[1-9]\d{6,14}$/

/** Mirrors the contract rules locally; the API still validates the same values. */
function validateAddress(values: CompanyAddressFormValues, errors: CompanyAddressErrors) {
  if (trimmed(values.addressLine1) === "") errors.addressLine1 = m.address_line_1_is_required()
  else if (trimmed(values.addressLine1).length > 200) {
    errors.addressLine1 = m.address_line_1_must_be_at_most_200()
  }
  if (trimmed(values.city) === "") errors.city = m.city_is_required()
  else if (trimmed(values.city).length > 100) {
    errors.city = m.city_must_be_at_most_100_characters()
  }
  if (!/^[A-Za-z]{2}$/.test(trimmed(values.country))) {
    errors.country = m.country_must_be_a_two_letter_iso_code()
  }
  if (trimmed(values.label).length > 50) errors.label = m.label_must_be_at_most_50_characters()
  if (trimmed(values.contactName).length > 100) {
    errors.contactName = m.contact_name_must_be_at_most_100_characters()
  }
  if (trimmed(values.addressLine2).length > 200) {
    errors.addressLine2 = m.address_line_2_must_be_at_most_200()
  }
  if (trimmed(values.region).length > 100) errors.region = m.region_must_be_at_most_100_characters()
  if (trimmed(values.district).length > 100) {
    errors.district = m.district_must_be_at_most_100_characters()
  }
  if (trimmed(values.postalCode) !== "" && !POSTAL_CODE.test(trimmed(values.postalCode))) {
    errors.postalCode = m.postal_code_format_is_invalid()
  }
  if (trimmed(values.phone) !== "" && !PHONE.test(trimmed(values.phone))) {
    errors.phone = m.phone_must_be_in_e_164_format_e()
  }
}

/** Builds the address payload; empty optional fields are omitted. */
export function buildCompanyAddress(values: CompanyAddressFormValues): {
  input: CompanyAddressInput
  errors: CompanyAddressErrors
} {
  const errors: CompanyAddressErrors = {}
  validateAddress(values, errors)
  const input: CompanyAddressInput = {
    type: values.type,
    label: orUndefined(values.label),
    contactName: orUndefined(values.contactName),
    addressLine1: trimmed(values.addressLine1),
    addressLine2: orUndefined(values.addressLine2),
    city: trimmed(values.city),
    region: orUndefined(values.region),
    district: orUndefined(values.district),
    postalCode: orUndefined(values.postalCode),
    country: trimmed(values.country).toUpperCase(),
    phone: orUndefined(values.phone),
  }
  return { input, errors }
}
