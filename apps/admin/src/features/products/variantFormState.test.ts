import { describe, expect, it } from "vitest"
import { buildVariantCreate, buildVariantUpdate, emptyVariant } from "./variantFormState"

const base = { ...emptyVariant, sku: "SKU-1", taxCategoryCode: "standard" }

describe("variant numeric fields", () => {
  it("sends empty fields as null", () => {
    const { variant, errors } = buildVariantCreate(base, [], [])
    expect(variant.weight).toBeNull()
    expect(variant.leadTimeDays).toBeNull()
    expect(errors).toEqual({})
  })

  it("parses valid integers, trimming spaces", () => {
    const values = { ...base, weight: " 250 ", minOrderQty: "2", backorderFloor: "-5" }
    const { variant, errors } = buildVariantCreate(values, [], [])
    expect(variant.weight).toBe(250)
    expect(variant.minOrderQty).toBe(2)
    expect(variant.backorderFloor).toBe(-5)
    expect(errors).toEqual({})
  })

  it("turns non-numeric text into null instead of NaN", () => {
    const { patch } = buildVariantUpdate({ ...base, height: "abc", orderMultiple: "1e999" }, [], [])
    expect(patch.height).toBeNull()
    expect(patch.orderMultiple).toBeNull()
    expect(JSON.stringify(patch)).not.toContain("NaN")
  })

  it("saves a gift card as a digital variant without stock", () => {
    const { variant, errors } = buildVariantCreate(
      { ...base, fulfillmentType: "gift_card", trackInventory: true },
      [],
      [],
    )
    expect(variant).toMatchObject({
      giftCard: true,
      fulfillmentType: "digital",
      trackInventory: false,
    })
    expect(errors).toEqual({})
    expect(buildVariantUpdate(base, [], []).patch.giftCard).toBe(false)
  })

  it("keeps decimals so the integer rule flags the field", () => {
    const { variant, errors } = buildVariantCreate({ ...base, weight: "1.5" }, [], [])
    expect(variant.weight).toBe(1.5)
    expect(errors.weight).toBeDefined()
  })
})
