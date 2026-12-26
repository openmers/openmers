import { describe, expect, it } from "vitest"
import { taxIdHint, taxIdTypeHint, toCompanyMembershipModel } from "./accountCompany"
import type { AccountCompanyProps } from "./accountCompanyView"

const COMPANY = {
  id: "com_1",
  name: "Acme Ltd",
  status: "approved" as const,
  role: "buyer" as const,
  paymentTermsDays: 30,
  priceListName: "Wholesale List",
}

describe("company field hints", () => {
  it("matches the form limits", () => {
    expect(taxIdHint()).toBe("At most 32 characters")
    expect(taxIdTypeHint()).toBe("2 to 16 characters")
  })
})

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

describe("company memberships page model", () => {
  const NEWER = {
    id: "com_2",
    name: "Bare Co",
    status: "pending" as const,
    role: "admin" as const,
    paymentTermsDays: null,
    priceListName: null,
  }

  it("maps every membership in newest-first order", () => {
    const memberships = [NEWER, COMPANY].map(toCompanyMembershipModel)
    expect(memberships.map((m) => m.name)).toEqual(["Bare Co", "Acme Ltd"])
    expect(memberships[1]?.paymentTermsText).toBe("Net 30 days")
    expect(memberships[1]?.priceListName).toBe("Wholesale List")
  })

  it("accepts two memberships in the page props", () => {
    const props: AccountCompanyProps = {
      lang: "en",
      defaultLang: "en",
      canonicalPath: "/account/company",
      title: "Company account",
      description: "Company account",
      accountPath: "/account",
      companyPath: "/account/company",
      signInPath: "/account/sign-in",
      statusMessage: null,
      errorMessage: null,
      memberships: [NEWER, COMPANY].map(toCompanyMembershipModel),
      form: { name: "", taxId: "", taxIdType: "" },
      approvals: [],
    }
    expect(props.memberships).toHaveLength(2)
  })
})
