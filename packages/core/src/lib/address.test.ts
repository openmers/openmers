import { describe, expect, it } from "vitest"
import { addressFields, addressTextLines } from "./address"

const base = { addressLine1: "Main St 1", city: "Istanbul", country: "TR" }
const ok = (patch: Record<string, unknown>) =>
  addressFields.safeParse({ ...base, ...patch }).success

describe("addressFields", () => {
  it("accepts and rejects postal codes", () => {
    expect(ok({ postalCode: "34000" })).toBe(true)
    expect(ok({ postalCode: "SW1A 1AA" })).toBe(true)
    expect(ok({ postalCode: "1" })).toBe(false)
    expect(ok({ postalCode: "-3400" })).toBe(false)
  })

  it("accepts E.164 phones only", () => {
    expect(ok({ phone: "+905551112233" })).toBe(true)
    expect(ok({ phone: "05551112233" })).toBe(false)
    expect(ok({ phone: "+0123456789" })).toBe(false)
  })

  it("upper-cases the country", () => {
    expect(addressFields.parse({ ...base, country: "tr" }).country).toBe("TR")
  })

  it("rejects a 51-character label", () => {
    expect(ok({ label: "x".repeat(50) })).toBe(true)
    expect(ok({ label: "x".repeat(51) })).toBe(false)
  })
})

describe("addressTextLines", () => {
  it("prints the known fields and names the country in the asked language", () => {
    const address = { firstName: "Ada", addressLine1: "Main 1", city: "Bonn", country: "DE", x: 1 }
    expect(addressTextLines(address)).toEqual(["Ada", "Main 1", "Bonn", "DE"])
    const district = { district: "Kadıköy", postalCode: "34710", city: "İstanbul" }
    expect(addressTextLines(district)).toEqual(["Kadıköy", "34710 İstanbul"])
    expect(addressTextLines(address, "tr").at(-1)).toBe("Almanya")
    expect(addressTextLines({ country: "Germany" }, "tr")).toEqual(["Germany"])
    expect(addressTextLines(null, "tr")).toEqual([])
  })
})
