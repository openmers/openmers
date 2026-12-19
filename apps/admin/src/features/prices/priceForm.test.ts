import { describe, expect, it } from "vitest"
import {
  buildCreate,
  buildUpdate,
  emptyPriceList,
  type FieldErrors,
  type PriceList,
  type PriceListValues,
  toLocalInput,
  validate,
} from "./priceForm"

const values = (patch: Partial<PriceListValues> = {}): PriceListValues => ({
  ...emptyPriceList,
  name: "Retail",
  currency: "USD",
  ...patch,
})

const errorsOf = (patch: Partial<PriceListValues>) => {
  const errors: FieldErrors = {}
  validate(values(patch), errors)
  return errors
}

const list = {
  publicId: "pl_1",
  name: "Retail",
  currency: "USD",
  type: "base",
  priority: 0,
  startsAt: null,
  endsAt: null,
  includesTax: false,
} as unknown as PriceList

describe("priceForm priority parsing", () => {
  it("accepts negative and non-decimal integer notations", () => {
    expect(buildCreate(values({ priority: "-5" })).input.priority).toBe(-5)
    // finding: exponent and hex notations pass as integers (1e3 -> 1000, 0x10 -> 16)
    expect(buildCreate(values({ priority: "1e3" })).input.priority).toBe(1000)
    expect(buildCreate(values({ priority: "0x10" })).input.priority).toBe(16)
    expect(errorsOf({ priority: "1e3" }).priority).toBeUndefined()
    expect(errorsOf({ priority: "0x10" }).priority).toBeUndefined()
  })

  it("rejects fractions and text, treats blank as unset", () => {
    expect(errorsOf({ priority: "1.5" }).priority).toBe("Enter a whole number.")
    expect(errorsOf({ priority: "abc" }).priority).toBe("Enter a whole number.")
    expect(errorsOf({ priority: "  " }).priority).toBeUndefined()
    expect(buildCreate(values({ priority: "  " })).input.priority).toBeUndefined()
  })

  it("caps priority at the int32 maximum", () => {
    expect(errorsOf({ priority: "2147483647" }).priority).toBeUndefined()
    expect(errorsOf({ priority: "2147483648" }).priority).toBe("Enter a whole number.")
    // finding: there is no lower bound, values below int32 minimum pass
    expect(errorsOf({ priority: "-2147483649" }).priority).toBeUndefined()
  })
})

describe("priceForm validate", () => {
  it("does not check that endsAt follows startsAt", () => {
    // finding: an end date before the start date passes client validation
    const errors = errorsOf({ startsAt: "2026-05-02T10:00", endsAt: "2026-05-01T10:00" })
    expect(errors).toEqual({})
  })

  it("reports broken dates per field", () => {
    const errors = errorsOf({ startsAt: "not a date", endsAt: "2026-13-45T99:99" })
    expect(errors.startsAt).toBe("Enter a valid date and time.")
    expect(errors.endsAt).toBe("Enter a valid date and time.")
  })

  it("accepts lowercase and padded currency and uppercases it on create", () => {
    expect(errorsOf({ currency: " usd " }).currency).toBeUndefined()
    expect(buildCreate(values({ currency: " eur " })).input.currency).toBe("EUR")
    expect(errorsOf({ currency: "US" }).currency).toBeDefined()
    expect(errorsOf({ currency: "US1" }).currency).toBeDefined()
    expect(errorsOf({ currency: "USDT" }).currency).toBeDefined()
  })

  it("checks name presence and the 200-character limit", () => {
    expect(errorsOf({ name: "   " }).name).toBe("Name is required.")
    expect(errorsOf({ name: "a".repeat(200) }).name).toBeUndefined()
    expect(errorsOf({ name: "a".repeat(201) }).name).toBe("Name must be at most 200 characters.")
  })
})

describe("priceForm buildUpdate", () => {
  it("never sends currency or type", () => {
    const { input } = buildUpdate(list, values({ currency: "eur", type: "sale", priority: "3" }))
    expect(input.publicId).toBe("pl_1")
    expect(input.patch).not.toHaveProperty("currency")
    expect(input.patch).not.toHaveProperty("type")
    expect(input.patch).toMatchObject({ name: "Retail", priority: 3, includesTax: false })
  })

  it("still validates the immutable currency field", () => {
    expect(buildUpdate(list, values({ currency: "x" })).errors.currency).toBeDefined()
  })
})

describe("priceForm local date input", () => {
  it("maps null to an empty string and back to null", () => {
    expect(toLocalInput(null)).toBe("")
    expect(buildCreate(values({ startsAt: "" })).input.startsAt).toBeNull()
  })

  it("zero-pads every component", () => {
    const ms = new Date(2026, 0, 2, 3, 4).getTime()
    expect(toLocalInput(ms)).toBe("2026-01-02T03:04")
  })

  it("round trips through the create payload at minute precision", () => {
    const ms = new Date(2026, 6, 15, 9, 30).getTime()
    const { input } = buildCreate(values({ startsAt: toLocalInput(ms), endsAt: toLocalInput(ms) }))
    expect(input.startsAt).toBe(ms)
    expect(input.endsAt).toBe(ms)
    const withSeconds = ms + 45_000
    expect(buildCreate(values({ startsAt: toLocalInput(withSeconds) })).input.startsAt).toBe(ms)
  })

  it("turns an invalid date into NaN in the payload", () => {
    expect(toLocalInput(Number.NaN)).toBe("NaN-NaN-NaNTNaN:NaN")
    expect(buildCreate(values({ startsAt: "garbage" })).input.startsAt).toBeNaN()
  })
})
