import { offerAudience } from "@openmers/contract/offers"
import { expect, it } from "vitest"
import { cartProgress } from "./cartProgress"
import { clockParts, countdownLeft, untilMidnight } from "./countdown"
import type { ShopOffer } from "./loadOffers"
import { offerEventFrom } from "./offerEvents"
import { isShown, offerPage } from "./shownOffers"

const NOW = Date.UTC(2026, 11, 31, 20)
const place = {
  page: "product",
  path: "/products/mug",
  lang: "en",
  country: null,
  now: NOW,
} as const
const offer = (audience: object, dates: object = {}): ShopOffer => ({
  id: "off_1",
  kind: "banner",
  startsAt: null,
  endsAt: null,
  config: {},
  audience: offerAudience.parse(audience),
  products: [],
  ...dates,
})

it("shows a sales tool where, when and to whom it is meant", () => {
  const shown = (audience: object, dates?: object) => isShown(offer(audience, dates), place)
  expect(shown({})).toBe(true)
  expect(shown({ pages: ["home"] })).toBe(false)
  expect(shown({ pages: ["home"], paths: ["/products/*"] })).toBe(true)
  expect(shown({ paths: ["/products/mug/"] })).toBe(true)
  expect(shown({ paths: ["/products/mug-2"] })).toBe(false)
  expect(shown({ hiddenPaths: ["/products/*"] })).toBe(false)
  expect(shown({ langs: ["tr"] })).toBe(false)
  // an unknown country is not one of those asked for
  expect(shown({ countries: ["TR"] })).toBe(false)
  expect(isShown(offer({ countries: ["TR"] }), { ...place, country: "TR" })).toBe(true)
  expect(shown({}, { startsAt: NOW + 1 })).toBe(false)
  expect(shown({}, { endsAt: NOW })).toBe(false)
})

it("tells the kind of a page", () => {
  expect(offerPage(null, true)).toBe("home")
  expect(offerPage(null, false)).toBe("other")
  expect(offerPage({ name: "collection_viewed", data: { title: "Mugs" } }, false)).toBe(
    "collection",
  )
})

it("counts down to a date, to the shop's midnight, or per visitor", () => {
  const left = (countdown: object) =>
    countdownLeft({ kind: "none", until: null, minutes: 15, ...countdown }, NOW, "Europe/Istanbul")
  expect(left({})).toBeNull()
  expect(left({ kind: "date", until: NOW + 5000 })).toBe(5000)
  expect(left({ kind: "date", until: NOW - 1 })).toBeNull()
  expect(left({ kind: "visitor" })).toBe(900_000)
  // 23:00 in Istanbul
  expect(untilMidnight(NOW, "Europe/Istanbul")).toBe(3_600_000)
  expect(clockParts(2 * 86_400_000 + 3_723_000)).toEqual({ days: 2, clock: "01:02:03" })
})

it("takes only known events of a sales tool", () => {
  expect(offerEventFrom({ id: "off_a1", event: "click" })).toEqual({ id: "off_a1", event: "click" })
  expect(offerEventFrom({ id: "off_a1", event: "buy" })).toBeNull()
  expect(offerEventFrom({ id: "ord_a1", event: "click" })).toBeNull()
  expect(offerEventFrom(null)).toBeNull()
})

it("shows how far the cart is from its next reward", () => {
  const tiers = [
    { at: 9000, reward: "percent", bp: 1000, amount: 1, product: "", label: "10%" },
    { at: 5000, reward: "shipping", bp: 1, amount: 1, product: "", label: "Free shipping" },
  ] as const
  const progress = (subtotal: number, currency = "USD") =>
    cartProgress({ basis: "amount", tiers: [...tiers] }, { subtotal, quantity: 1, currency }, "USD")
  expect(progress(2500)).toMatchObject({ percent: 25, next: { left: 2500 } })
  expect(progress(2500)?.next?.tier.label).toBe("Free shipping")
  expect(progress(7000)).toMatchObject({ percent: 75, next: { left: 2000 } })
  expect(progress(9000)).toMatchObject({ percent: 100, next: null })
  // an amount means the shop's own currency only
  expect(progress(9000, "EUR")).toBeNull()
})
