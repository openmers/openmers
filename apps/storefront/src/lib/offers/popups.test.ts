import { expect, it } from "vitest"
import { mayOpen, type PopupRules, remembers, turnTo } from "./popupRules"
import { signUpFrom } from "./signUpFrom"

const DAY = 86_400_000
const rules = (change: Partial<PopupRules> = {}): PopupRules => ({
  after: 5,
  scroll: null,
  exit: false,
  add: false,
  again: "days",
  days: 7,
  sources: [],
  device: "all",
  visitors: "all",
  teaser: false,
  reminder: true,
  type: "signup",
  prizes: [],
  ...change,
})
const visitor = { now: 100 * DAY, visit: "v2", isNew: true, desktop: true, source: "Instagram" }

it("opens a pop-up only for the visitors it is meant for", () => {
  const opens = (change: Partial<PopupRules>) => mayOpen(rules(change), {}, visitor)
  expect(opens({})).toBe(true)
  expect(opens({ device: "mobile" })).toBe(false)
  expect(opens({ visitors: "returning" })).toBe(false)
  expect(opens({ sources: ["instagram"] })).toBe(true)
  expect(opens({ sources: ["google"] })).toBe(false)
})

it("leaves one who closed it alone for as long as asked, and one who signed up for good", () => {
  const seen = (change: Partial<PopupRules>, days: number, memory = {}) =>
    mayOpen(rules(change), { at: visitor.now - days * DAY, visit: "v1", ...memory }, visitor)
  expect(seen({}, 6)).toBe(false)
  expect(seen({}, 7)).toBe(true)
  expect(seen({}, 90, { done: true })).toBe(false)
  expect(seen({ type: "age" }, 8, { done: true })).toBe(true)
  expect(seen({ again: "visit" }, 0)).toBe(true)
  expect(seen({ again: "visit" }, 0, { visit: "v2" })).toBe(false)
  expect(seen({ again: "never" }, 90)).toBe(false)
})

it("keeps the code on the page until it ends", () => {
  expect(remembers(rules(), { code: "A1", expiresAt: null }, 5)).toBe(true)
  expect(remembers(rules(), { code: "A1", expiresAt: 4 }, 5)).toBe(false)
  expect(remembers(rules({ reminder: false }), { code: "A1" }, 5)).toBe(false)
})

it("stops the wheel with the middle of the slice at the top", () => {
  expect((turnTo(2, 60) + 2.5 * 60) % 360).toBe(0)
})

it("takes only a sign-up it can pass on", () => {
  const good = { id: "off_1", email: " a@b.co ", lang: "tr", name: " Ada " }
  expect(signUpFrom(good)).toEqual({ id: "off_1", email: "a@b.co", lang: "tr", name: "Ada" })
  expect(signUpFrom({ ...good, email: "a b@c" })).toBeNull()
  expect(signUpFrom({ ...good, id: "../x" })).toBeNull()
  expect(signUpFrom(null)).toBeNull()
})
