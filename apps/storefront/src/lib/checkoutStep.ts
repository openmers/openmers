import type { CheckoutModel } from "./checkoutView"

export type CheckoutStep = "address" | "shipping" | "payment"

/**
 * What the shopper has to do next. Each step is a form of its own, so a later one is shown only once the
 * earlier is saved: sending it would drop what is typed in the others. `edit` reopens a saved step.
 * The billing address is asked with the payment, so its errors stay there.
 */
export function checkoutStep(
  checkout: Pick<CheckoutModel, "email" | "address" | "shippingOptions" | "deliveryCountries">,
  addressErrors: Record<string, string>,
  edit: string | null = null,
): CheckoutStep {
  const { email, address, shippingOptions, deliveryCountries } = checkout
  if (
    edit === "address" ||
    !email ||
    !address.addressLine1 ||
    deliveryCountries?.includes(address.country.toUpperCase()) === false ||
    Object.keys(addressErrors).some((name) => !name.startsWith("billing_"))
  )
    return "address"
  const chosen = shippingOptions.length === 0 || shippingOptions.some((option) => option.selected)
  return chosen && edit !== "shipping" ? "payment" : "shipping"
}
