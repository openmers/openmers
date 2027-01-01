import { describe, expect, it } from "vitest"
import { personalizationPatternProblem } from "../../../lib/textPattern"
import { effectiveDefinition, personalizationField } from "./schema"

const accepted = [
  "^[A-Z]{3}$",
  "^[A-Za-z0-9 .'-]{1,40}$",
  "[A-Z]+",
  "\\d{4}-\\d{2}-\\d{2}",
  "^(red|blue)$",
  "\\(?\\d{3}\\)?[- ]?\\d{3}-\\d{4}",
  "a[+]b",
  "a{2,4}b",
  "(?:ab)+",
  "abc\\?",
  "x{1,}",
]

const rejected: [string, RegExp][] = [
  ["a".repeat(201), /too long/],
  ["(a)\\1", /backreferences/],
  ["\\k<name>", /backreferences/],
  ["(?<name>a)\\k<name>", /backreferences/],
  ["(?=a)a", /lookahead/],
  ["(?!a)b", /lookahead/],
  ["(?<=a)b", /lookahead or lookbehind/],
  ["(?<!a)b", /lookahead or lookbehind/],
  ["(a+)+", /nested quantifiers/],
  ["(a*)*", /nested quantifiers/],
  ["(a+)*", /nested quantifiers/],
  ["(?:a+)+", /nested quantifiers/],
  ["(a?){2}", /nested quantifiers/],
  ["((a+))+", /nested quantifiers/],
  ["([", /not a valid regular expression/],
]

describe("personalizationPatternProblem", () => {
  it("accepts safe simple patterns", () => {
    for (const pattern of accepted) expect(personalizationPatternProblem(pattern)).toBeNull()
  })

  it("rejects unsafe or invalid patterns", () => {
    for (const [pattern, message] of rejected) {
      expect(personalizationPatternProblem(pattern), pattern).toMatch(message)
    }
  })

  it("is enforced by the shared field schema", () => {
    const base = { key: "code", type: "text", customizesGoods: true }
    expect(personalizationField.safeParse({ ...base, pattern: "^[A-Z]{3}$" }).success).toBe(true)
    const bad = personalizationField.safeParse({ ...base, pattern: "(a+)+" })
    expect(bad.success).toBe(false)
    expect(bad.error?.issues[0]?.message).toMatch(/nested quantifiers/)
    const long = personalizationField.safeParse({ ...base, pattern: "a".repeat(201) })
    expect(long.success).toBe(false)
  })

  it("malformed stored definition counts as disabled", () => {
    const raw = {
      enabled: true,
      fields: [{ key: "code", type: "text", pattern: "(a+)+" }],
    }
    expect(effectiveDefinition(raw, null)).toBeNull()
  })
})
