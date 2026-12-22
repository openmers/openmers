import type { CheckoutFields } from "@openmers/contract"
import { describe, expect, it } from "vitest"
import { emptyAddressForm } from "./accountAddresses"
import {
  accountAddressFieldErrors,
  blamesBillingAddress,
  checkoutAddressFieldErrors,
  checkoutRequiredFields,
  EMAIL_MESSAGE,
  fieldErrorAria,
  fieldErrorId,
  REQUIRED_MESSAGE,
  TAX_ID_MESSAGE,
} from "./addressFormErrors"
import { DEFAULT_CHECKOUT_FIELDS } from "./checkoutView"

const address = {
  firstName: "",
  lastName: "",
  company: "",
  addressLine1: "Main 1",
  addressLine2: "",
  city: "Berlin",
  region: "",
  district: "",
  postalCode: "",
  country: "DE",
  phone: "",
  taxId: "",
  taxIdType: "",
}
const billing = { ...address, addressLine1: "", city: "", country: "" }
const FIELDS: CheckoutFields = { ...DEFAULT_CHECKOUT_FIELDS }

function modelForm(fields: CheckoutFields = FIELDS) {
  return { address, billing, fields }
}

describe("field error aria", () => {
  it("derives the error element id from the field name", () => {
    expect(fieldErrorId("postalCode")).toBe("postalCode-error")
    expect(fieldErrorId("billing_city")).toBe("billing_city-error")
  })

  it("returns aria attributes only when the field has an error", () => {
    expect(fieldErrorAria("city", null)).toEqual({})
    expect(fieldErrorAria("city", "")).toEqual({})
    expect(fieldErrorAria("city", "Required")).toEqual({
      "aria-invalid": "true",
      "aria-describedby": "city-error",
    })
  })
})

describe("accountAddressFieldErrors", () => {
  it("marks nothing without the invalid code", () => {
    expect(accountAddressFieldErrors(null, {})).toEqual({})
    expect(accountAddressFieldErrors("stale", {})).toEqual({})
  })

  it("marks missing required fields and skips empty optional fields", () => {
    expect(accountAddressFieldErrors("invalid", emptyAddressForm())).toEqual({
      addressLine1: REQUIRED_MESSAGE,
      city: REQUIRED_MESSAGE,
      country: REQUIRED_MESSAGE,
    })
  })

  it("accepts filled required fields and flags malformed optional ones", () => {
    const filled = {
      ...emptyAddressForm(),
      addressLine1: "Main 1",
      city: "Berlin",
      country: "DE",
    }
    expect(accountAddressFieldErrors("invalid", filled)).toEqual({})
    const bad = accountAddressFieldErrors("invalid", { ...filled, postalCode: "!", phone: "123" })
    expect(bad.postalCode).toMatch(/postal/)
    expect(bad.phone).toMatch(/phone/)
  })
})

describe("checkoutAddressFieldErrors", () => {
  it("returns no errors without a known address error code or model", () => {
    expect(checkoutAddressFieldErrors(null, modelForm())).toEqual({})
    expect(checkoutAddressFieldErrors("shipping_failed", modelForm())).toEqual({})
    expect(checkoutAddressFieldErrors("address_invalid", null)).toEqual({})
  })

  it("marks the email field when the address is not an email", () => {
    expect(checkoutAddressFieldErrors("email_invalid", modelForm())).toEqual({
      email: "Enter a valid email address.",
    })
  })

  it("marks the email field for email_required", () => {
    expect(checkoutAddressFieldErrors("email_required", modelForm())).toEqual({
      email: EMAIL_MESSAGE,
    })
  })

  it("marks only fields that are actually missing when the shipping address is invalid", () => {
    expect(checkoutAddressFieldErrors("address_invalid", modelForm())).toEqual({})
    const broken = { ...address, addressLine1: "", city: "", country: "" }
    expect(
      checkoutAddressFieldErrors("address_invalid", { ...modelForm(), address: broken }),
    ).toEqual({
      addressLine1: REQUIRED_MESSAGE,
      city: REQUIRED_MESSAGE,
      country: REQUIRED_MESSAGE,
    })
  })

  it("requires options the channel made required and ignores hidden ones", () => {
    const required: CheckoutFields = { ...FIELDS, company: "required", phone: "required" }
    const errors = checkoutAddressFieldErrors("address_invalid", modelForm(required))
    expect(errors.company).toBe(REQUIRED_MESSAGE)
    expect(errors.phone).toBe(REQUIRED_MESSAGE)
    expect(checkoutRequiredFields(required)).toEqual(
      expect.arrayContaining(["addressLine1", "city", "country", "company", "phone"]),
    )
    const hidden = checkoutAddressFieldErrors(
      "address_invalid",
      modelForm({ ...FIELDS, phone: "hidden" }),
    )
    expect(hidden.phone).toBeUndefined()
  })

  it("prefixes billing errors with billing_ and checks the billing values", () => {
    const errors = checkoutAddressFieldErrors("billing_invalid", modelForm())
    expect(errors).toEqual({
      billing_addressLine1: REQUIRED_MESSAGE,
      billing_city: REQUIRED_MESSAGE,
      billing_country: REQUIRED_MESSAGE,
    })
    const hidden = checkoutAddressFieldErrors(
      "billing_invalid",
      modelForm({ ...FIELDS, company: "hidden" }),
    )
    expect(hidden.billing_company).toBeUndefined()
  })

  it("marks the tax number when nothing else explains the refusal", () => {
    const withTax = { ...modelForm(), address: { ...address, taxId: "123" } }
    expect(checkoutAddressFieldErrors("address_invalid", withTax)).toEqual({
      taxId: TAX_ID_MESSAGE,
    })
    const noCity = { ...withTax, address: { ...withTax.address, city: "" } }
    expect(checkoutAddressFieldErrors("address_invalid", noCity)).toEqual({
      city: REQUIRED_MESSAGE,
    })
    const refused = "invalid tax id"
    expect(blamesBillingAddress({ taxId: "" }, { taxId: "123" }, refused)).toBe(true)
    expect(blamesBillingAddress({ taxId: "123" }, { taxId: "" }, refused)).toBe(false)
  })
})
