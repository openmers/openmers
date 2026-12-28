import type { ShopClient } from "./api"
import { billingAddressInput } from "./checkoutAddressInput"
import { type CheckoutErrorCode, mapError } from "./checkoutErrors"
import { toAddressModel } from "./checkoutView"

type Address = Parameters<ShopClient["cart"]["setAddress"]>[0]["shipping"]
type Saved = {
  error?: CheckoutErrorCode /** The cart's version is not that of the form any more. */
  moved?: boolean
}

/**
 * Keeps the billing address asked with the payment on the cart, before the order is placed. What the answer says
 * depends on the form alone: a form sent twice has to ask for the same order twice.
 */
export async function saveBilling(formData: FormData, api: ShopClient): Promise<Saved> {
  if (!formData.has("billing_city")) return {}
  const same = formData.get("billingSame") === "1"
  if (same && formData.get("billingSaved") !== "1") return {}
  const billing = same ? null : billingAddressInput(formData)
  if (!same && (billing === null || billing === "invalid")) return { error: "billing_invalid" }
  try {
    const { cart } = await api.cart.get()
    // sent a second time, or changed elsewhere: the total tells whether the buyer saw this cart
    if (!cart?.shippingAddress || !cart.email || String(cart.version) !== formData.get("version")) {
      return { moved: true }
    }
    const known = Object.entries(toAddressModel(cart.shippingAddress)).filter(([, value]) => value)
    await api.cart.setAddress({
      shipping: Object.fromEntries(known) as Address,
      ...(billing && billing !== "invalid" ? { billing } : {}),
      email: cart.email,
    })
    return { moved: true }
  } catch (error) {
    const code = mapError(error, "billing_invalid")
    return { error: code === "address_invalid" ? "billing_invalid" : code }
  }
}
