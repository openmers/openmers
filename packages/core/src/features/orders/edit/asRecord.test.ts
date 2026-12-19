import { describe, expect, it } from "vitest"
import { asRecord } from "./loadAmendmentInput"

describe("asRecord", () => {
  it("parses a stored JSON object and passes objects through", () => {
    expect(asRecord('{"country":"TR"}')).toEqual({ country: "TR" })
    expect(asRecord({ country: "DE" })).toEqual({ country: "DE" })
    expect(asRecord(null)).toBeNull()
  })

  it("returns null for corrupt JSON", () => {
    expect(asRecord("{broken")).toBeNull()
  })
})
