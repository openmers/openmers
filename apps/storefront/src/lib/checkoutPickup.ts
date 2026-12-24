import type { ShopClient } from "./api"
import type { CheckoutActionContext, CheckoutActionResult } from "./checkout"
import { type CheckoutErrorCode, mapError } from "./checkoutErrors"

/** The shopper collects the order: a place and a name instead of an address. */
export async function setPickup(
  formData: FormData,
  api: ShopClient,
  { checkoutPath }: CheckoutActionContext,
): Promise<CheckoutActionResult> {
  const read = (name: string) => String(formData.get(name) ?? "").trim()
  const fail = (code: CheckoutErrorCode): CheckoutActionResult => ({
    kind: "error",
    code,
    location: `${checkoutPath}?error=${code}`,
  })
  const phone = read("phone")
  const input = {
    method: read("method"),
    email: read("email"),
    firstName: read("firstName"),
    lastName: read("lastName"),
  }
  if (Object.values(input).includes("")) return fail("pickup_failed")
  try {
    await api.cart.setPickup({ ...input, ...(phone ? { phone } : {}) })
    return { kind: "redirect", location: `${checkoutPath}#payment` }
  } catch (error) {
    const code = mapError(error, "pickup_failed")
    // the address form shows those errors, and this shopper filled in none
    const other = ["address_invalid", "email_invalid", "email_required"].includes(code)
    return fail(other ? "pickup_failed" : code)
  }
}
