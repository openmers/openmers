export const companyAddressTypes = ["shipping", "billing"] as const
export type CompanyAddressType = (typeof companyAddressTypes)[number]

export const companyAddressTypeLabel: Record<CompanyAddressType, string> = {
  shipping: "Shipping",
  billing: "Billing",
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
  if (trimmed(values.addressLine1) === "") errors.addressLine1 = "Address line 1 is required."
  else if (trimmed(values.addressLine1).length > 200) {
    errors.addressLine1 = "Address line 1 must be at most 200 characters."
  }
  if (trimmed(values.city) === "") errors.city = "City is required."
  else if (trimmed(values.city).length > 100) {
    errors.city = "City must be at most 100 characters."
  }
  if (!/^[A-Za-z]{2}$/.test(trimmed(values.country))) {
    errors.country = "Country must be a two-letter ISO code."
  }
  if (trimmed(values.label).length > 50) errors.label = "Label must be at most 50 characters."
  if (trimmed(values.contactName).length > 100) {
    errors.contactName = "Contact name must be at most 100 characters."
  }
  if (trimmed(values.addressLine2).length > 200) {
    errors.addressLine2 = "Address line 2 must be at most 200 characters."
  }
  if (trimmed(values.region).length > 100) errors.region = "Region must be at most 100 characters."
  if (trimmed(values.district).length > 100) {
    errors.district = "District must be at most 100 characters."
  }
  if (trimmed(values.postalCode) !== "" && !POSTAL_CODE.test(trimmed(values.postalCode))) {
    errors.postalCode = "Postal code format is invalid."
  }
  if (trimmed(values.phone) !== "" && !PHONE.test(trimmed(values.phone))) {
    errors.phone = "Phone must be in E.164 format, e.g. +14155550123."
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
