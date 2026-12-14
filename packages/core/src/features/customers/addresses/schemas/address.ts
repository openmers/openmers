import type { z } from "zod"
import { addressFields } from "../../../../lib/address"
import { validateTaxIdFormat } from "../../../companies/validateTaxIdFormat"

export { addressFields }

// Format check only (never a registry lookup); rules live in the companies feature.
export const addressSchema = addressFields.refine(
  (a) => !a.taxId || validateTaxIdFormat(a.country, a.taxId),
  { path: ["taxId"], message: "invalid tax id" },
)

export type AddressInput = z.input<typeof addressSchema>
export type Address = z.output<typeof addressSchema>
