import { describe, expect, it } from "vitest"
import {
  buildCompanyAddress,
  type CompanyAddressFormValues,
  emptyCompanyAddress,
} from "./companyAddressesForm"

const valid: CompanyAddressFormValues = {
  ...emptyCompanyAddress,
  addressLine1: "  Main Street 1  ",
  city: "Istanbul",
  country: "tr",
}

describe("buildCompanyAddress", () => {
  it("requires address line 1, city and a two-letter country", () => {
    const { errors } = buildCompanyAddress(emptyCompanyAddress)
    expect(errors.addressLine1).toBe("Address line 1 is required.")
    expect(errors.city).toBe("City is required.")
    expect(errors.country).toBe("Country must be a two-letter ISO code.")
  })

  it("enforces field lengths", () => {
    const { errors } = buildCompanyAddress({
      ...valid,
      addressLine1: "x".repeat(201),
      city: "x".repeat(101),
      label: "x".repeat(51),
      contactName: "x".repeat(101),
      addressLine2: "x".repeat(201),
      region: "x".repeat(101),
      district: "x".repeat(101),
    })
    expect(errors.addressLine1).toBe("Address line 1 must be at most 200 characters.")
    expect(errors.city).toBe("City must be at most 100 characters.")
    expect(errors.label).toBe("Label must be at most 50 characters.")
    expect(errors.contactName).toBe("Contact name must be at most 100 characters.")
    expect(errors.addressLine2).toBe("Address line 2 must be at most 200 characters.")
    expect(errors.region).toBe("Region must be at most 100 characters.")
    expect(errors.district).toBe("District must be at most 100 characters.")
  })

  it("rejects invalid postal codes and phones, and accepts valid ones", () => {
    expect(buildCompanyAddress({ ...valid, postalCode: "-1" }).errors.postalCode).toBe(
      "Postal code format is invalid.",
    )
    expect(buildCompanyAddress({ ...valid, phone: "12345" }).errors.phone).toBe(
      "Phone must be in E.164 format, e.g. +14155550123.",
    )
    const ok = buildCompanyAddress({
      ...valid,
      postalCode: "34000",
      phone: "+14155550123",
    })
    expect(ok.errors).toEqual({})
    expect(ok.input).toMatchObject({ postalCode: "34000", phone: "+14155550123" })
  })

  it("trims required fields, uppercases country and omits empty optional fields", () => {
    const { input, errors } = buildCompanyAddress(valid)
    expect(errors).toEqual({})
    expect(input).toEqual({
      type: "shipping",
      label: undefined,
      contactName: undefined,
      addressLine1: "Main Street 1",
      addressLine2: undefined,
      city: "Istanbul",
      region: undefined,
      district: undefined,
      postalCode: undefined,
      country: "TR",
      phone: undefined,
    })
  })
})
