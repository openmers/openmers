import type { CheckoutRefusal } from "@openmers/contract"
import { RpcError } from "@openmers/contract/client"
import { rejectedField } from "./rejectedField"

export type CheckoutErrorCode =
  | "cart_empty"
  | "cart_changed"
  | "email_required"
  | "email_invalid"
  | "address_invalid"
  | "billing_invalid"
  | "shipping_failed"
  | "payment_failed"
  | "terms_required"
  | "company_required"
  | "company_blocked"
  | "phone_code_sent"
  | "phone_code_wrong"
  | "phone_code_limit"
  | "app_refused"
  | "checkout_failed"

/** Refusals of the address step: the page shows the submitted form again with its fields marked. */
export const ADDRESS_ERROR_CODES = new Set([
  "email_required",
  "email_invalid",
  "address_invalid",
  "billing_invalid",
])

/** The order needs one more answer: the page keeps what was filled in and asks for it. */
export const PHONE_CODE_ERRORS = new Set(["phone_code_sent", "phone_code_wrong"])
export const ORDER_FORM_ERRORS = new Set([...PHONE_CODE_ERRORS, "app_refused"])

/** Why one of the shop's own apps stopped the order; `null` for every other error. */
export function appRefusal(error: unknown): CheckoutRefusal["refused"] | null {
  if (!(error instanceof RpcError) || error.code !== "INVALID_INPUT") return null
  return (error.data as Partial<CheckoutRefusal> | undefined)?.refused ?? null
}

/** What the shop refused, told apart by the API's message (all of them `INVALID_INPUT`). */
const REFUSED: readonly [RegExp, CheckoutErrorCode][] = [
  [/company required/i, "company_required"],
  [/required checkout field missing|shipping address required/i, "address_invalid"],
  [/shipping method not selected/i, "shipping_failed"],
  [/^email required/i, "email_required"],
  [/^phone code sent/i, "phone_code_sent"],
  [/^phone code wrong/i, "phone_code_wrong"],
  [/^phone code limit/i, "phone_code_limit"],
]

/** Known API refusals of a checkout step; anything else is the step's own `fallback`. */
export function mapError(error: unknown, fallback: CheckoutErrorCode): CheckoutErrorCode {
  if (!(error instanceof RpcError)) return fallback
  if (appRefusal(error)) return "app_refused"
  const refused = rejectedField(error)
  if (refused === "email") return "email_invalid"
  if (refused === "billing") return "billing_invalid"
  if (error.code === "CART_CHANGED") return "cart_changed"
  if (error.code === "NOT_FOUND") return "cart_empty"
  if (error.code === "TERMS_REQUIRED") return "terms_required"
  if (error.code === "COMPANY_ORDER_NOT_ALLOWED") return "company_blocked"
  if (error.code !== "INVALID_INPUT") return fallback
  return REFUSED.find(([message]) => message.test(error.message))?.[1] ?? fallback
}
