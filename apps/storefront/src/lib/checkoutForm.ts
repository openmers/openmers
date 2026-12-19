import type { CheckoutAddressModel } from "./checkoutView"

const ADDRESS_KEYS: readonly (keyof CheckoutAddressModel)[] = [
  "firstName",
  "lastName",
  "company",
  "addressLine1",
  "addressLine2",
  "city",
  "region",
  "district",
  "postalCode",
  "country",
  "phone",
  "taxId",
  "taxIdType",
]

function readAddress(formData: FormData, prefix: string): CheckoutAddressModel {
  const address = {} as CheckoutAddressModel
  for (const key of ADDRESS_KEYS) {
    const value = formData.get(`${prefix}${key}`)
    address[key] = typeof value === "string" ? value.trim() : ""
  }
  return address
}

export function readSubmittedForm(formData: FormData) {
  const email = formData.get("email")
  const billing = readAddress(formData, "billing_")
  return {
    email: typeof email === "string" ? email.trim() : "",
    address: readAddress(formData, ""),
    billing,
    hasBillingAddress: Object.values(billing).some(Boolean),
  }
}
