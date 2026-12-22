import { toE164 } from "../../../../lib/phone"
import { CustomerError } from "../../types"
import { type Address, addressSchema } from "./address"

/**
 * Per-country address schemas (`<country>.ts` files, keyed by ISO alpha-2). Only the generic default exists
 * now; a country pack adds its file here. Every country schema must output the generic `Address` shape.
 */
const COUNTRY_SCHEMAS: Readonly<Record<string, typeof addressSchema>> = {}

export function addressSchemaFor(country: string): typeof addressSchema {
  return COUNTRY_SCHEMAS[country.trim().toUpperCase()] ?? addressSchema
}

/** Validates with the country schema, reading a local phone number with it; invalid input is `INVALID_INPUT`. */
export function parseAddress(input: unknown): Address {
  const raw = typeof input === "object" && input ? (input as Record<string, unknown>) : null
  const country = String(raw?.country ?? "")
  const phone = raw?.phone
  const parsed = addressSchemaFor(country).safeParse(
    typeof phone === "string" ? { ...raw, phone: toE164(phone, country) } : input,
  )
  if (!parsed.success) throw new CustomerError("INVALID_INPUT", parsed.error.message)
  return parsed.data
}

export { type Address, type AddressInput, addressSchema } from "./address"
