import { describe, expect, it } from "vitest"
import {
  accountAddressPath,
  accountCompanyPath,
  accountOrderDocumentPath,
  accountOrdersPath,
  accountPath,
} from "./accountRoutes"

describe("account paths", () => {
  it("adds the language prefix only for non-default languages", () => {
    expect(accountPath("en", "EN", "signIn")).toBe("/account/sign-in")
    expect(accountPath("tr", "en", "reset")).toBe("/tr/account/reset")
    expect(accountOrdersPath("tr", "en")).toBe("/tr/account/orders")
    expect(accountCompanyPath("en", "en")).toBe("/account/company")
  })

  it("encodes ids", () => {
    expect(accountAddressPath("en", "en", "a/b")).toBe("/account/addresses/a%2Fb")
    expect(accountOrderDocumentPath("tr", "en", "x y")).toBe("/tr/account/orders/x%20y/document")
  })
})
