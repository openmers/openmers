import { expect, it } from "vitest"
import { checkoutStep } from "./checkoutStep"

it("opens a step once the one before it is saved", () => {
  const address = { addressLine1: "1 Main St", country: "de" } as Parameters<
    typeof checkoutStep
  >[0]["address"]
  const parcel = {
    id: "s",
    name: "Parcel",
    description: null,
    amountText: "$5",
    arrivesText: "",
    selected: false,
  }
  const saved = { email: "a@b.co", address, shippingOptions: [parcel], deliveryCountries: null }
  expect(checkoutStep({ ...saved, email: "" }, {})).toBe("address")
  expect(checkoutStep({ ...saved, address: { ...address, addressLine1: "" } }, {})).toBe("address")
  expect(checkoutStep(saved, { city: "Enter a city" })).toBe("address")
  expect(checkoutStep(saved, {})).toBe("shipping")
  expect(checkoutStep({ ...saved, deliveryCountries: ["DE"] }, {})).toBe("shipping")
  // the shop does not deliver there
  expect(checkoutStep({ ...saved, deliveryCountries: ["TR"] }, {})).toBe("address")
  expect(checkoutStep({ ...saved, shippingOptions: [{ ...parcel, selected: true }] }, {})).toBe(
    "payment",
  )
  // nothing to ship
  expect(checkoutStep({ ...saved, shippingOptions: [] }, {})).toBe("payment")
  const done = { ...saved, shippingOptions: [{ ...parcel, selected: true }] }
  // the billing address is asked with the payment
  expect(checkoutStep(done, { billing_city: "Enter a city" })).toBe("payment")
  // while a saved step is being changed the order cannot be placed with the old value
  expect(checkoutStep(done, {}, "address")).toBe("address")
  expect(checkoutStep(done, {}, "shipping")).toBe("shipping")
  expect(checkoutStep(saved, {}, "payment")).toBe("shipping")
})
