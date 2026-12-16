import { describe, expect, it } from "vitest"
import { selectPriceLists } from "./selectPriceLists"

describe("selectPriceLists", () => {
  it("returns the company list first, then the customer group lists", () => {
    expect(selectPriceLists({ companyPriceListId: 1, groupPriceListIds: [2, 3] })).toEqual([
      1, 2, 3,
    ])
  })

  it("falls back to group lists and drops duplicate ids", () => {
    expect(selectPriceLists({ groupPriceListIds: [2, 2, 3] })).toEqual([2, 3])
    expect(selectPriceLists({ companyPriceListId: 2, groupPriceListIds: [2, 3] })).toEqual([2, 3])
    expect(selectPriceLists({})).toEqual([])
  })
})
