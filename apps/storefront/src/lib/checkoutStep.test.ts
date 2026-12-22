import { expect, it } from "vitest"
import { checkoutStep } from "./checkoutStep"

it("opens a step once the one before it is saved", () => {
  const address = { addressLine1: "1 Main St" } as Parameters<typeof checkoutStep>[0]["address"]
  const parcel = { id: "s", name: "Parcel", amountText: "$5", selected: false }
  const saved = { email: "a@b.co", address, shippingOptions: [parcel] }
  expect(checkoutStep({ ...saved, email: "" }, {})).toBe("address")
  expect(checkoutStep({ ...saved, address: { ...address, addressLine1: "" } }, {})).toBe("address")
  expect(checkoutStep(saved, { city: "Enter a city" })).toBe("address")
  expect(checkoutStep(saved, {})).toBe("shipping")
  expect(checkoutStep({ ...saved, shippingOptions: [{ ...parcel, selected: true }] }, {})).toBe(
    "payment",
  )
  // nothing to ship
  expect(checkoutStep({ ...saved, shippingOptions: [] }, {})).toBe("payment")
})
