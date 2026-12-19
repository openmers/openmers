import { describe, expect, it } from "vitest"
import { readSubmittedForm } from "./checkoutForm"

function form(entries: Record<string, string | Blob>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

describe("readSubmittedForm", () => {
  it("trims values and fills missing fields with empty strings", () => {
    const result = readSubmittedForm(form({ email: "  a@b.test ", firstName: " Ada ", city: "X" }))
    expect(result.email).toBe("a@b.test")
    expect(result.address.firstName).toBe("Ada")
    expect(result.address.city).toBe("X")
    expect(result.address.taxIdType).toBe("")
    expect(Object.keys(result.address)).toHaveLength(13)
    expect(result.hasBillingAddress).toBe(false)
  })

  it("reads the billing_ prefix and flags a billing address when any field is set", () => {
    const result = readSubmittedForm(form({ billing_city: " Y ", city: "X" }))
    expect(result.billing.city).toBe("Y")
    expect(result.address.city).toBe("X")
    expect(result.hasBillingAddress).toBe(true)
  })

  it("treats whitespace-only billing and file uploads as empty", () => {
    const result = readSubmittedForm(
      form({ billing_city: "   ", email: new Blob(["x"]), billing_phone: new Blob(["1"]) }),
    )
    expect(result.email).toBe("")
    expect(result.billing.phone).toBe("")
    expect(result.hasBillingAddress).toBe(false)
  })
})
