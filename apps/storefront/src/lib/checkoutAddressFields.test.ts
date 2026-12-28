import { expect, it } from "vitest"
import { addressFields } from "./checkoutAddressFields"
import { DEFAULT_CHECKOUT_FIELDS, toAddressModel } from "./checkoutView"

const names = (over: Partial<Parameters<typeof addressFields>[0]>) =>
  addressFields({
    kind: "shipping",
    address: toAddressModel(null),
    fields: DEFAULT_CHECKOUT_FIELDS,
    deliveryCountries: null,
    ...over,
  }).map(({ name, required, wide }) => `${name}${required ? "*" : ""}${wide ? " wide" : ""}`)

it("asks for what the shop and its countries need, short fields beside each other", () => {
  expect(names({})).toEqual([
    "firstName*",
    "lastName*",
    "company wide",
    "addressLine1* wide",
    "addressLine2",
    "postalCode",
    "city*",
    "district",
    "region wide",
    "phone wide",
  ])
  const fields = {
    ...DEFAULT_CHECKOUT_FIELDS,
    company: "hidden",
    postalCode: "hidden",
    phone: "required",
  } as const
  expect(names({ fields, deliveryCountries: ["TR"] })).toEqual([
    "firstName*",
    "lastName*",
    "addressLine1* wide",
    "addressLine2 wide",
    "city*",
    "district",
    "phone* wide",
    "taxId wide",
  ])
})

it("asks for the kind of tax number on an invoice outside of Turkey", () => {
  expect(names({ kind: "billing", deliveryCountries: ["DE"] }).slice(-2)).toEqual([
    "taxId",
    "taxIdType",
  ])
  expect(names({ kind: "billing", deliveryCountries: ["TR"] }).at(-1)).toBe("taxId wide")
})
