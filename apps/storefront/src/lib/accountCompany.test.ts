import { describe, expect, it } from "vitest"
import { toCompanyMembershipModel } from "./accountCompany"

const COMPANY = {
  id: "com_1",
  name: "Acme Ltd",
  status: "approved" as const,
  role: "buyer" as const,
  paymentTermsDays: 30,
  priceListName: "Wholesale List",
}

describe("company membership view model", () => {
  it("maps payment terms and the assigned price list to display rows", () => {
    const model = toCompanyMembershipModel(COMPANY)
    expect(model.paymentTermsText).toBe("Net 30 days")
    expect(model.priceListName).toBe("Wholesale List")
  })

  it("leaves both rows empty when the company has no terms or price list", () => {
    const model = toCompanyMembershipModel({
      ...COMPANY,
      paymentTermsDays: null,
      priceListName: null,
    })
    expect(model.paymentTermsText).toBeNull()
    expect(model.priceListName).toBeNull()
  })
})
