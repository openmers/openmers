import { describe, expect, it } from "vitest"
import {
  buildCompanyCreate,
  buildCompanyUpdate,
  type CompanyDetail,
  emptyCompany,
  toCompanyValues,
} from "./companiesForm"

const company: CompanyDetail = {
  id: "cmp_1",
  name: "Acme Ltd",
  taxId: "1234567890",
  taxIdType: "VKN",
  status: "approved",
  paymentTermsDays: 30,
  priceListId: null,
  version: 4,
  createdAt: 1,
  updatedAt: 2,
  members: [],
  addresses: [],
}

describe("company form values", () => {
  it("maps a company row to form strings", () => {
    expect(toCompanyValues(company)).toEqual({
      name: "Acme Ltd",
      taxId: "1234567890",
      taxIdType: "VKN",
      paymentTermsDays: "30",
      priceListId: "",
      status: "approved",
    })
  })

  it("maps null tax fields and payment terms to empty strings", () => {
    expect(
      toCompanyValues({ ...company, taxId: null, taxIdType: null, paymentTermsDays: null }),
    ).toMatchObject({ taxId: "", taxIdType: "", paymentTermsDays: "" })
  })
})

describe("buildCompanyCreate", () => {
  it("requires a name", () => {
    const { errors } = buildCompanyCreate({ ...emptyCompany, name: "   " })
    expect(errors.name).toBe("Name is required.")
  })

  it("omits empty optional fields and keeps the chosen status", () => {
    const { input, errors } = buildCompanyCreate({ ...emptyCompany, name: "  Acme  " })
    expect(errors).toEqual({})
    expect(input).toEqual({ name: "Acme", status: "pending" })
    expect("taxId" in input).toBe(true)
    expect(input.taxId).toBeUndefined()
  })

  it("passes trimmed tax fields and integer payment terms", () => {
    const { input } = buildCompanyCreate({
      name: "Acme",
      taxId: " 123 ",
      taxIdType: " VKN ",
      paymentTermsDays: "45",
      priceListId: "",
      status: "approved",
    })
    expect(input).toMatchObject({
      taxId: "123",
      taxIdType: "VKN",
      paymentTermsDays: 45,
      status: "approved",
    })
  })

  it("rejects broken tax fields and payment terms", () => {
    const { errors } = buildCompanyCreate({
      ...emptyCompany,
      name: "Acme",
      taxId: "x".repeat(33),
      taxIdType: "a",
      paymentTermsDays: "1.5",
    })
    expect(errors.taxId).toBeDefined()
    expect(errors.taxIdType).toBe("Tax id type must be at least 2 characters.")
    expect(errors.paymentTermsDays).toBe("Enter a whole number of days.")
  })

  it("rejects payment terms outside 0–3650", () => {
    const over = buildCompanyCreate({
      ...emptyCompany,
      name: "Acme",
      paymentTermsDays: "4000",
    })
    expect(over.errors.paymentTermsDays).toBe("Payment terms must be between 0 and 3650 days.")
  })
})

describe("buildCompanyUpdate", () => {
  it("sends the loaded version and clears empty optional fields with null", () => {
    const { input, errors } = buildCompanyUpdate(company, {
      name: "Acme Ltd",
      taxId: "",
      taxIdType: "",
      paymentTermsDays: "",
      priceListId: "",
      status: "suspended",
    })
    expect(errors).toEqual({})
    expect(input).toEqual({
      id: "cmp_1",
      version: 4,
      patch: {
        name: "Acme Ltd",
        taxId: null,
        taxIdType: null,
        paymentTermsDays: null,
        priceListId: null,
        status: "suspended",
      },
    })
  })

  it("returns field errors without touching the version", () => {
    const { input, errors } = buildCompanyUpdate(company, {
      ...toCompanyValues(company),
      name: "",
    })
    expect(errors.name).toBe("Name is required.")
    expect(input.version).toBe(4)
  })
})
