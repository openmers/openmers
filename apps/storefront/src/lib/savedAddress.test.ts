import { expect, it } from "vitest"
import type { CheckoutAddressModel } from "./checkoutView"
import { savedAddressLines } from "./savedAddress"

it("writes a saved address in short lines without its blank parts", () => {
  const address = {
    firstName: "Ada",
    lastName: "Test",
    company: "",
    addressLine1: "1 Main St",
    addressLine2: "",
    city: "Austin",
    region: "TX",
    district: "",
    postalCode: "78701",
    country: "US",
    phone: "",
    taxId: "",
    taxIdType: "",
  } satisfies CheckoutAddressModel
  expect(savedAddressLines(address, "en")).toEqual([
    "Ada Test",
    "1 Main St",
    "Austin, TX, 78701, United States",
  ])
})
