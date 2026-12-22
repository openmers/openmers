import { expect, it } from "vitest"
import { parseAmount } from "./parseAmount"

it("reads both decimal signs and refuses what could mean two amounts", () => {
  const cases: [string, number | null][] = [
    ["25", 2500],
    ["19.9", 1990],
    ["19,90", 1990],
    ["1.234,50", 123450],
    ["1,234.50", 123450],
    ["1.234.567,00", 123456700],
    ["1.234", null],
    ["1,234", null],
    ["1.2,34", null],
    ["19.999", null],
    ["-5", null],
    ["$5", null],
    ["", null],
  ]
  for (const [text, minor] of cases) expect([text, parseAmount(text, "USD")]).toEqual([text, minor])
  expect(parseAmount("1200", "JPY")).toBe(1200)
  expect(parseAmount("12.5", "JPY")).toBeNull()
  expect(parseAmount("1.234", "KWD")).toBe(1234)
})
