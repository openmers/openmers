import { describe, expect, it } from "vitest"
import { emptyLocation, toCreateInput } from "./stockForm"

describe("toCreateInput", () => {
  it("trims required and optional fields and maps blanks to null", () => {
    expect(
      toCreateInput({
        ...emptyLocation,
        name: "  Main warehouse ",
        addressLine1: " Street 1 ",
        city: "  ",
        countryCode: " tr ",
      }),
    ).toMatchObject({
      name: "Main warehouse",
      addressLine1: "Street 1",
      addressLine2: null,
      city: null,
      countryCode: "TR",
      active: true,
      pickupEnabled: false,
    })
  })

  it("sends channelPriority only when it is a whole number", () => {
    expect(
      toCreateInput({ ...emptyLocation, name: "A", channelPriority: " 3 " }).channelPriority,
    ).toBe(3)
    expect(
      toCreateInput({ ...emptyLocation, name: "A", channelPriority: "1.5" }).channelPriority,
    ).toBeUndefined()
    expect(
      toCreateInput({ ...emptyLocation, name: "A", channelPriority: "-2" }).channelPriority,
    ).toBeUndefined()
    expect(
      toCreateInput({ ...emptyLocation, name: "A", channelPriority: "" }).channelPriority,
    ).toBeUndefined()
  })

  it("keeps boolean flags as given", () => {
    expect(
      toCreateInput({ ...emptyLocation, name: "A", active: false, pickupEnabled: true }),
    ).toMatchObject({ active: false, pickupEnabled: true })
  })
})
