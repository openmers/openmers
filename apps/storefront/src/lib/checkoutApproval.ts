import type { ShopClient } from "./api"
import type { CheckoutActionContext, CheckoutActionResult } from "./checkout"
import { mapError } from "./checkoutErrors"

/** The order waits for an approver of the company; the buyer follows it on the company page. */
export async function askApproval(
  formData: FormData,
  api: ShopClient,
  { checkoutPath, companyPath }: CheckoutActionContext,
): Promise<CheckoutActionResult> {
  const text = (name: string) => {
    const value = formData.get(name)
    return typeof value === "string" ? value.trim() : ""
  }
  const company = text("company")
  const note = text("note")
  try {
    await api.checkout.requestApproval({
      ...(company ? { company } : {}),
      ...(note ? { note } : {}),
    })
    return { kind: "redirect", location: `${companyPath}?status=approval_sent` }
  } catch (error) {
    const code = mapError(error, "checkout_failed")
    return { kind: "error", code, location: `${checkoutPath}?error=${code}` }
  }
}
