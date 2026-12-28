import { expect, it } from "vitest"
import { formatPhone, hasNumber, isComplete, isTooLong } from "./phoneFormat"

it.each([
  ["5530", "TR", "+90 553 0", "TR"],
  ["0553 000 00 00", "TR", "+90 553 000 00 00", "TR"],
  ["+90 0553", "TR", "+90 553", "TR"],
  ["+905530000000", "DE", "+90 553 000 00 00", "TR"],
  ["0049 30 123456", "TR", "+49 30 123456", "DE"],
  // the zero is part of an Italian number
  ["06 1234 5678", "IT", "+39 06 1234 5678", "IT"],
  // a shared code keeps the country that was chosen
  ["+1 416", "CA", "+1 416", "CA"],
  ["", "TR", "", "TR"],
  ["+", "TR", "+", "TR"],
])("groups %s typed in %s", (typed, country, text, found) => {
  expect(formatPhone(typed, country)).toEqual({ text, country: found })
})

it("knows an unfinished number", () => {
  expect(hasNumber("+90 ", "TR")).toBe(false)
  expect(hasNumber("+90 5", "TR")).toBe(true)
  expect(isComplete("+90 553 000 00")).toBe(false)
  expect(isComplete("+90 553 000 00 00")).toBe(true)
  expect(isTooLong("+90 553 000 00 000", "+90 553 000 00 00")).toBe(true)
  expect(isTooLong("+90 553 000 00 0", "+90 553 000 00")).toBe(false)
})
