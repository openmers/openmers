// The address part of a checkout form, as the shop API takes it.

export type AddressInput = {
  firstName?: string
  lastName?: string
  company?: string
  addressLine1: string
  addressLine2?: string
  city: string
  region?: string
  district?: string
  postalCode?: string
  country: string
  phone?: string
  taxId?: string
  taxIdType?: string
}

/** Optional address fields are omitted when blank, never sent as `""`. */
const OPTIONAL_ADDRESS_FIELDS = [
  "firstName",
  "lastName",
  "company",
  "addressLine2",
  "region",
  "district",
  "postalCode",
  "phone",
  "taxId",
  "taxIdType",
] as const

/** Every billing field, used to tell an untouched section apart from a partially filled one. */
const BILLING_FIELDS = ["addressLine1", "city", "country", ...OPTIONAL_ADDRESS_FIELDS] as const

export function field(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === "string" ? value.trim() : ""
}

export function addressInput(formData: FormData, prefix = ""): AddressInput | null {
  const read = (name: string) => field(formData, `${prefix}${name}`)
  const addressLine1 = read("addressLine1")
  const city = read("city")
  const country = read("country").toUpperCase()
  if (!addressLine1 || !city || !/^[A-Z]{2}$/.test(country)) return null
  const address: AddressInput = { addressLine1, city, country }
  for (const key of OPTIONAL_ADDRESS_FIELDS) {
    const value = read(key)
    if (value) address[key] = value
  }
  return address
}

/**
 * `null`: the section is empty, so billing stays equal to shipping.
 * `"invalid"`: some billing fields are filled but the required address is incomplete.
 */
export function billingAddressInput(formData: FormData): AddressInput | null | "invalid" {
  const touched = BILLING_FIELDS.some((key) => field(formData, `billing_${key}`) !== "")
  if (!touched) return null
  return addressInput(formData, "billing_") ?? "invalid"
}
