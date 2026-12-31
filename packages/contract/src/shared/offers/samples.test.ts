import { expect, it } from "vitest"
import { needsSamples, OFFER_KINDS, OFFER_TEMPLATES, parseOfferConfig, withSamples } from "./index"

const ids = ["p1", "p2", "p3", "p4"]

it("fills only what has no product yet, with settings that still fit", () => {
  for (const kind of OFFER_KINDS)
    for (const { config } of OFFER_TEMPLATES[kind]("en")) {
      const filled = withSamples(kind, config, ids)
      expect(needsSamples(kind, filled)).toBe(false)
      expect(parseOfferConfig(kind, filled)).toEqual(filled)
    }
  const gift = parseOfferConfig("gift", { product: "mine" })
  expect(withSamples("gift", gift, ids)).toBe(gift)
  // a shop without products
  expect(withSamples("gift", parseOfferConfig("gift", {}), [])).toMatchObject({ product: "" })
})
