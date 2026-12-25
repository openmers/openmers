import { expect, it } from "vitest"
import { arrivesText } from "./checkoutShippingView"

it("names the days in the shopper's language, one when both are the same", () => {
  expect(arrivesText({ from: "2026-12-28", to: "2026-12-30" }, "en")).toMatch(/Dec 28\s–\s30/)
  expect(arrivesText({ from: "2026-12-28", to: "2026-12-28" }, "en")).toBe("Arrives Dec 28")
  expect(arrivesText(null, "en")).toBe("")
})
