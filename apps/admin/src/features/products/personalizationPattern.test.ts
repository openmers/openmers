import { describe, expect, it } from "vitest"
import { patternProblem } from "./personalizationPattern"

describe("patternProblem", () => {
  it.each(["", "[A-Z]{2,4}", "\\d+", "(?:ab)+", "(?<code>[a-z]+)-\\d"])("accepts %j", (pattern) => {
    expect(patternProblem(pattern)).toBeNull()
  })

  it("refuses patterns over 200 characters", () => {
    expect(patternProblem("a".repeat(200))).toBeNull()
    expect(patternProblem("a".repeat(201))).toMatch(/too long/)
  })

  it.each([
    ["(a)\\1", /backreferences/],
    ["(?<x>a)\\k<x>", /backreferences/],
    ["a(?=b)", /lookahead/],
    ["(?<!a)b", /lookahead/],
    ["(a+)+", /nested quantifiers/],
    ["(a*){2}", /nested quantifiers/],
    ["(?#x)", /not a valid/],
    ["(", /not a valid/],
    ["[", /not a valid/],
    ["a{2,1}", /not a valid/],
  ])("refuses %j", (pattern, problem) => {
    expect(patternProblem(pattern)).toMatch(problem)
  })
})
