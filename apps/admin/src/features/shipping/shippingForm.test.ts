import { describe, expect, it } from "vitest"
import {
  buildCreate,
  buildUpdate,
  emptyShipping,
  type ShippingFormValues,
  type ShippingMethodDetail,
  toValues,
} from "./shippingForm"

const values = (patch: Partial<ShippingFormValues> = {}): ShippingFormValues => ({
  ...emptyShipping,
  name: "Standard",
  calculator: { amount: "500" },
  channelIds: ["chn_main"],
  ...patch,
})

const base = {
  publicId: "shm_1",
  name: "Standard",
  zoneId: null,
  taxCategoryCode: "standard",
  pickupLocationId: null,
  calculatorCode: "flat",
  calculatorArgs: { amount: 500 },
  channelIds: ["chn_main"],
} as unknown as ShippingMethodDetail

const errorsOf = (patch: Partial<ShippingFormValues>) => buildCreate(values(patch)).errors

describe("shippingForm validation", () => {
  it("passes a valid flat method", () => {
    const { input, errors } = buildCreate(values())
    expect(errors).toEqual({})
    expect(input.calculatorArgs).toEqual({ amount: 500 })
  })

  it("round-trips fees per currency and names the currency of a bad one", () => {
    const calculatorArgs = { amount: 500, currencies: { EUR: { amount: 450 } } }
    const loaded = toValues({ ...base, calculatorArgs })
    expect(loaded.currencyCalculators).toEqual({ EUR: { amount: "450" } })
    expect(buildUpdate(base, loaded).input.patch.calculatorArgs).toEqual(calculatorArgs)
    expect(errorsOf({ currencyCalculators: { EUR: { amount: "" } } }).calculator).toMatch(/^EUR: /)
  })

  it("limits zone and pickup ids to 64 characters after trimming", () => {
    const ok = `  ${"z".repeat(64)}  `
    expect(errorsOf({ zoneId: ok, pickupLocationId: ok })).toEqual({})
    const long = "z".repeat(65)
    const errors = errorsOf({ zoneId: long, pickupLocationId: long })
    expect(errors.zoneId).toBe("Must be at most 64 characters.")
    expect(errors.pickupLocationId).toBe("Must be at most 64 characters.")
  })

  it("limits the name to 200 and the tax category to 100 characters", () => {
    expect(errorsOf({ name: "n".repeat(200), taxCategoryCode: "t".repeat(100) })).toEqual({})
    const errors = errorsOf({ name: "n".repeat(201), taxCategoryCode: "t".repeat(101) })
    expect(errors.name).toBe("Name must be at most 200 characters.")
    expect(errors.taxCategoryCode).toBe("Tax category must be at most 100 characters.")
  })

  it("requires a name and tax category that are not just whitespace", () => {
    const errors = errorsOf({ name: "   ", taxCategoryCode: "  " })
    expect(errors.name).toBe("Name is required.")
    expect(errors.taxCategoryCode).toBe("Tax category is required.")
  })

  it("flags an unknown calculator and sends empty args", () => {
    const { input, errors } = buildCreate(values({ calculatorCode: "teleport" }))
    expect(errors.calculator).toBe("Choose a calculator.")
    expect(input.calculatorArgs).toEqual({})
    expect(input.calculatorCode).toBe("teleport")
  })

  it("keys calculator argument errors to the calculator section", () => {
    const { input, errors } = buildCreate(values({ calculator: { amount: "" } }))
    expect(errors.calculator).toMatch(/required/)
    expect(input.calculatorArgs).toEqual({})
  })
})

describe("shippingForm payloads", () => {
  it("turns blank or whitespace ids into null and trims the rest", () => {
    const { input } = buildCreate(
      values({ name: " Express ", zoneId: "   ", pickupLocationId: " loc_1 " }),
    )
    expect(input).toMatchObject({
      name: "Express",
      zoneId: null,
      pickupLocationId: "loc_1",
      taxCategoryCode: "standard",
    })
  })

  it("create never sends channelIds or publicId", () => {
    const { input } = buildCreate(values())
    expect(input).not.toHaveProperty("channelIds")
    expect(input).not.toHaveProperty("publicId")
  })

  it("update sends the base publicId and a patch without channelIds", () => {
    const { input, errors } = buildUpdate(base, values({ zoneId: "zone_eu" }))
    expect(errors).toEqual({})
    expect(input.publicId).toBe("shm_1")
    expect(input.patch).not.toHaveProperty("channelIds")
    expect(input.patch).not.toHaveProperty("publicId")
    expect(input.patch).toMatchObject({ zoneId: "zone_eu", calculatorArgs: { amount: 500 } })
  })

  it("update validates like create", () => {
    expect(buildUpdate(base, values({ name: "" })).errors.name).toBe("Name is required.")
  })
})
