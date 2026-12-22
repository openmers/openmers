import type { CheckoutAddressModel } from "./checkoutView"
import { countryOptions } from "./countries"

/** A stored address as short lines: name, street, place, phone, tax number; blank parts are left out. */
export function savedAddressLines(address: CheckoutAddressModel, lang: string): string[] {
  const country = countryOptions(lang).find((option) => option.code === address.country)?.name
  const join = (parts: (string | undefined)[], separator = ", ") =>
    parts.filter(Boolean).join(separator)
  return [
    join([join([address.firstName, address.lastName], " "), address.company]),
    join([address.addressLine1, address.addressLine2]),
    join([address.district, address.city, address.region, address.postalCode, country]),
    address.phone,
    join([address.taxIdType, address.taxId], " "),
  ].filter(Boolean)
}
