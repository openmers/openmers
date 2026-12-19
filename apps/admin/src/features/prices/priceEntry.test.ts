import { describe, expect, it } from "vitest"
import { buildPriceItems } from "./priceEntry"

describe("buildPriceItems", () => {
  it("converts amounts and compare-at per currency: JPY 0, USD 2, KWD 3", () => {
    expect(
      buildPriceItems([{ variantPublicId: "v1", amount: "123", compareAt: "" }], "JPY"),
    ).toEqual({
      items: [{ variantPublicId: "v1", amount: 123, compareAtAmount: null }],
      invalid: [],
    })
    expect(
      buildPriceItems([{ variantPublicId: "v2", amount: "12.34", compareAt: "15" }], "USD"),
    ).toEqual({
      items: [{ variantPublicId: "v2", amount: 1234, compareAtAmount: 1500 }],
      invalid: [],
    })
    expect(
      buildPriceItems([{ variantPublicId: "v3", amount: "1.234", compareAt: "2.345" }], "KWD"),
    ).toEqual({
      items: [{ variantPublicId: "v3", amount: 1234, compareAtAmount: 2345 }],
      invalid: [],
    })
  })

  it("falls back to 2 digits for an unknown currency", () => {
    expect(
      buildPriceItems([{ variantPublicId: "v1", amount: "12.34", compareAt: "" }], "XYZ"),
    ).toEqual({
      items: [{ variantPublicId: "v1", amount: 1234, compareAtAmount: null }],
      invalid: [],
    })
  })

  it("reports malformed amounts and compare-at values as invalid", () => {
    expect(
      buildPriceItems(
        [
          { variantPublicId: "bad-amount", amount: "abc", compareAt: "" },
          { variantPublicId: "bad-compare", amount: "10", compareAt: "12.3.4" },
          { variantPublicId: "ok", amount: "10", compareAt: "" },
        ],
        "USD",
      ),
    ).toEqual({
      items: [{ variantPublicId: "ok", amount: 1000, compareAtAmount: null }],
      invalid: ["bad-amount", "bad-compare"],
    })
  })
})
