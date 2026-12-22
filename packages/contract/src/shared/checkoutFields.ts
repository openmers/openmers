import { z } from "zod"

// Checkout address fields an admin can make required, optional or hidden per channel.
export const CHECKOUT_FIELD_NAMES = [
  "company",
  "addressLine2",
  "phone",
  "district",
  "state",
  "postalCode",
  "taxId",
] as const
export type CheckoutFieldName = (typeof CHECKOUT_FIELD_NAMES)[number]

export const checkoutFieldModes = ["required", "optional", "hidden"] as const
export type CheckoutFieldMode = (typeof checkoutFieldModes)[number]

const mode = z.enum(checkoutFieldModes)

export const checkoutFieldsSchema = z.object({
  company: mode,
  addressLine2: mode,
  phone: mode,
  district: mode,
  state: mode,
  postalCode: mode,
  taxId: mode,
})
export type CheckoutFields = z.infer<typeof checkoutFieldsSchema>

export const checkoutFieldsPatchSchema = checkoutFieldsSchema.partial()

export const defaultCheckoutFields: CheckoutFields = {
  company: "optional",
  addressLine2: "optional",
  phone: "optional",
  district: "optional",
  state: "optional",
  postalCode: "optional",
  taxId: "optional",
}
