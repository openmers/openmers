import { expect, it } from "vitest"
import { nudge } from "./nudge"

it.each([
  ["5", 1, {}, "6"],
  ["", 1, {}, "1"],
  ["", 1, { min: 5 }, "5"],
  ["12.50", 1, {}, "13.50"],
  ["12,5", -1, {}, "11,5"],
  ["0.1", 1, { step: 0.2 }, "0.3"],
  ["9", 10, { max: 10 }, "10"],
  ["0", -1, { min: 0 }, "0"],
  ["-3", 1, { min: 0 }, "-2"],
  ["-3", -1, { min: 0 }, "-3"],
  ["1.250,00", 1, {}, "1.250,00"],
  ["abc", 1, {}, "abc"],
])("%s and %i steps within %o give %s", (text, steps, limits, expected) => {
  expect(nudge(text, steps, limits)).toBe(expected)
})
