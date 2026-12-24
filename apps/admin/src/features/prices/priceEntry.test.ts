import { describe, expect, it } from "vitest"
import { readEntries } from "./priceEntry"

describe("readEntries", () => {
  it("sorts edited rows into prices, cleared variants and mistakes", () => {
    const edited = {
      priced: { amount: "12,34", compareAt: "15" },
      plain: { amount: "9", compareAt: " " },
      emptied: { amount: " ", compareAt: "" },
      forgotten: { amount: "", compareAt: "15" },
      wrong: { amount: "1x", compareAt: "" },
    }
    expect(readEntries(edited, "USD")).toEqual({
      items: [
        { variantPublicId: "priced", amount: 1234, compareAtAmount: 1500 },
        { variantPublicId: "plain", amount: 900, compareAtAmount: null },
      ],
      cleared: ["emptied"],
      invalid: ["forgotten", "wrong"],
    })
  })
})
