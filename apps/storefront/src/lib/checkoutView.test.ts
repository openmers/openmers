import { describe, expect, it } from "vitest"
import type { CheckoutErrorCode } from "./checkout"
import { checkoutErrorMessage } from "./checkoutErrors"
import { toInstructionsModel } from "./checkoutInstructions"

const FALLBACK = "Something went wrong. Please try again."

describe("checkoutErrorMessage", () => {
  const known: Record<CheckoutErrorCode, string> = {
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

  it.each(Object.entries(known))("maps %s to its message", (code, message) => {
    expect(checkoutErrorMessage(code)).toBe(message)
  })

  it("returns null when there is no code", () => {
    expect(checkoutErrorMessage(null)).toBeNull()
    expect(checkoutErrorMessage("")).toBeNull()
  })

  it("falls back to a generic line for unknown codes without echoing them", () => {
    expect(checkoutErrorMessage("nope")).toBe(FALLBACK)
    expect(checkoutErrorMessage("<script>")).toBe(FALLBACK)
  })

  it("falls back for Object.prototype keys", () => {
    expect(checkoutErrorMessage("constructor")).toBe(FALLBACK)
    expect(checkoutErrorMessage("toString")).toBe(FALLBACK)
  })
})

describe("toInstructionsModel", () => {
  const expiresAt = Date.UTC(2026, 0, 5, 13, 45)

  it("formats the expiry in the page language and UTC", () => {
    const model = toInstructionsModel({ expiresAt }, "de-DE")
    expect(model.expiresText).toBe(
      new Intl.DateTimeFormat("de-DE", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(expiresAt),
    )
  })

  it("falls back to en-US for an invalid language", () => {
    const model = toInstructionsModel({ expiresAt }, "not a locale!")
    expect(model.expiresText).toBe(
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(expiresAt),
    )
  })
})
