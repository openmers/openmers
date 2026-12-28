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
  | "pickup_failed"
  | "shipping_failed"
  | "tip_invalid"
  | "payment_failed"
  | "terms_required"
  | "company_required"
  | "company_blocked"
  | "approval_required"
  | "phone_code_sent"
  | "phone_code_wrong"
  | "phone_code_limit"
  | "quantity_rule"
  | "app_refused"
  | "coupon_failed"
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
  [/^quantity rule/i, "quantity_rule"],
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
  if (error.code === "APPROVAL_REQUIRED") return "approval_required"
  if (error.code !== "INVALID_INPUT") return fallback
  return REFUSED.find(([message]) => message.test(error.message))?.[1] ?? fallback
}

/** Known checkout failures; unknown codes fall back to a generic line (query text is never echoed). */
const CHECKOUT_ERROR_MESSAGES: Record<CheckoutErrorCode, string> = {
  cart_empty: "Your cart is empty. Add an item before checking out.",
  cart_changed: "Your cart changed. Please review it and try again.",
  email_required: "Enter your email address.",
  email_invalid: "Enter a valid email address.",
  address_invalid: "Check the address fields and try again.",
  billing_invalid: "Check the billing address fields and try again.",
  pickup_failed: "Choose a place and fill in your name, email and phone.",
  shipping_failed: "Choose one of the available shipping methods.",
  tip_invalid: "Enter the tip as an amount, like 5 or 7.50.",
  payment_failed: "That payment method is not available right now.",
  terms_required: "Accept the terms to place your order.",
  company_required: "Choose the company to place this order for.",
  company_blocked:
    "Your company account can't place orders right now. Ask your company admin to check its status and your role.",
  approval_required: "Your company has to approve this order first.",
  phone_code_sent: "We sent a code to your phone. Type it below to place your order.",
  phone_code_wrong: "That code is not right. Check the message and try again.",
  phone_code_limit: "Too many tries. Choose another payment method, or try again tomorrow.",
  quantity_rule: "An item cannot be ordered in this quantity. Check the quantities in your cart.",
  app_refused: "Something is missing in your order. Check the marked fields and try again.",
  coupon_failed: "That coupon code was not accepted.",
  checkout_failed: "Your order could not be placed. Please try again.",
}

export function checkoutErrorMessage(code: string | null): string | null {
  if (!code) return null
  // Own keys only: the code comes from the query string.
  if (Object.hasOwn(CHECKOUT_ERROR_MESSAGES, code))
    return CHECKOUT_ERROR_MESSAGES[code as CheckoutErrorCode]
  return "Something went wrong. Please try again."
}
