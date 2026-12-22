import type { CheckoutModel } from "./checkoutView"

export type CheckoutStep = "address" | "shipping" | "payment"

/**
 * What the shopper has to do next. Each step is a form of its own, so a later one is shown only once the
 * earlier is saved: sending it would drop what is typed in the others.
 */
export function checkoutStep(
  checkout: Pick<CheckoutModel, "email" | "address" | "shippingOptions">,
  addressErrors: Record<string, string>,
): CheckoutStep {
  const { email, address, shippingOptions } = checkout
  if (!email || !address.addressLine1 || Object.keys(addressErrors).length > 0) return "address"
  const chosen = shippingOptions.length === 0 || shippingOptions.some((option) => option.selected)
  return chosen ? "payment" : "shipping"
}
