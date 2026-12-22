import { expect, it } from "vitest"
import { addressLines } from "./addressLines"

it("prints the filled fields in postal order with the country name", () => {
  expect(
    addressLines({
      firstName: "Ada",
      lastName: "Stone",
      addressLine1: "1 Main St",
      addressLine2: " ",
      postalCode: "62701",
      city: "Springfield",
      country: "us",
      phone: "+1 555 0100",
      extra: { nested: true },
    }),
  ).toEqual(["Ada Stone", "1 Main St", "62701 Springfield", "United States", "+1 555 0100"])
})

it("keeps an unknown country code and survives an empty address", () => {
  expect(addressLines({ country: "not a code" })).toEqual(["not a code"])
  expect(addressLines(null)).toEqual([])
})
