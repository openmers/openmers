import type { CheckoutFields } from "@openmers/contract"
import type { CheckoutAddressModel } from "./checkoutView"
import { COUNTRIES_WITH_REGIONS } from "./countries"

type Name = Exclude<keyof CheckoutAddressModel, "country">
type Field = { name: Name; label: string; autocomplete: string; maxLength?: number }
export type CheckoutAddressField = Field & {
  required: boolean
  /** Takes a row of its own. */
  wide: boolean
}

/** Rows of the form; two short fields share one. */
const ROWS: readonly (readonly Field[])[] = [
  [
    { name: "firstName", label: "First name", autocomplete: "given-name", maxLength: 100 },
    { name: "lastName", label: "Last name", autocomplete: "family-name", maxLength: 100 },
  ],
  [{ name: "company", label: "Company", autocomplete: "organization", maxLength: 200 }],
  [{ name: "addressLine1", label: "Address", autocomplete: "address-line1", maxLength: 200 }],
  [
    {
      name: "addressLine2",
      label: "Address line 2",
      autocomplete: "address-line2",
      maxLength: 200,
    },
    { name: "postalCode", label: "Postal code", autocomplete: "postal-code", maxLength: 12 },
  ],
  [
    { name: "city", label: "City", autocomplete: "address-level2", maxLength: 100 },
    { name: "district", label: "District", autocomplete: "address-level3", maxLength: 100 },
  ],
  [{ name: "region", label: "State or region", autocomplete: "address-level1", maxLength: 100 }],
  [{ name: "phone", label: "Phone", autocomplete: "tel", maxLength: 32 }],
  [
    { name: "taxId", label: "Tax number", autocomplete: "off", maxLength: 50 },
    { name: "taxIdType", label: "Tax number type", autocomplete: "off", maxLength: 30 },
  ],
]
const ALWAYS: readonly Name[] = ["firstName", "lastName", "addressLine1", "city"]
const SETTING: Partial<Record<Name, keyof CheckoutFields>> = {
  company: "company",
  addressLine2: "addressLine2",
  region: "state",
  district: "district",
  postalCode: "postalCode",
  phone: "phone",
  taxId: "taxId",
  taxIdType: "taxId",
}

/** What the form asks for, after the shop's settings and the countries it delivers to. */
export function addressFields({
  kind,
  address,
  fields,
  deliveryCountries,
}: {
  kind: "shipping" | "billing"
  address: CheckoutAddressModel
  fields: CheckoutFields
  deliveryCountries: readonly string[] | null
}): CheckoutAddressField[] {
  const only = deliveryCountries?.length === 1 ? (deliveryCountries[0] ?? null) : null
  const turkey = only === "TR" || address.country === "TR"
  const mode = (name: Name) => {
    const setting = SETTING[name]
    if (setting) return fields[setting]
    return ALWAYS.includes(name) ? "required" : "optional"
  }
  const asked = (name: Name): boolean => {
    if (mode(name) === "hidden") return false
    if (name === "taxIdType") return kind === "billing" && !turkey
    // Invoices there carry the buyer's identity or tax number, so it is asked with the address.
    if (name === "taxId") return kind === "billing" || turkey || mode(name) === "required"
    // A shop that delivers to one country without states asks for none, unless the merchant requires it.
    if (name === "region" && kind === "shipping") {
      const none = only !== null && !COUNTRIES_WITH_REGIONS.has(only)
      return mode(name) === "required" || address.region !== "" || !none
    }
    return true
  }
  return ROWS.flatMap((row) => {
    const shown = row.filter(({ name }) => asked(name))
    return shown.map((field) => ({
      ...field,
      label: field.name === "taxId" && turkey ? "Identity or tax number" : field.label,
      required: mode(field.name) === "required",
      wide: shown.length === 1,
    }))
  })
}
