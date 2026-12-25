import type { AppFunction, CheckoutInput, CheckoutVerdict } from "@openmers/app"
import { licenceOf } from "../lib/register"

/** Right before an order: only a licence the register knows lets it through. */
const check: AppFunction<CheckoutInput<"licence">, CheckoutVerdict> = async (order, { store }) => {
  const { fields, lang } = order
  if (await licenceOf(store, fields.licence ?? "")) return null
  const message = lang === "tr" ? "Bu lisans bulunamadı." : "This licence was not found."
  return { message, field: "licence" }
}

export default check
