import { describe, expect, it } from "vitest"
import { checkManifest, satisfiesEngine } from "./checkManifest"

const manifest = (value: unknown) => [
  { path: "theme.json", content: JSON.stringify(value, null, 2) },
]

describe("checkManifest", () => {
  it("accepts an engine range the shell meets and a boolean supports.b2b", () => {
    expect(checkManifest(manifest({ engine: "^1.0.0", supports: { b2b: false } }))).toEqual([])
  })

  it("rejects a missing or unreadable theme.json", () => {
    expect(checkManifest([])).toEqual([{ path: "theme.json", line: 1, rule: "manifest missing" }])
    expect(checkManifest([{ path: "theme.json", content: "{" }])).toEqual([
      { path: "theme.json", line: 1, rule: "manifest json" },
    ])
    expect(checkManifest(manifest([1]))).toEqual([
      { path: "theme.json", line: 1, rule: "manifest json" },
    ])
  })

  it("rejects an unmet or missing engine and a non-boolean supports.b2b, with the key's line", () => {
    expect(checkManifest(manifest({ engine: "^2.0.0", supports: { b2b: "yes" } }))).toEqual([
      { path: "theme.json", line: 2, rule: "engine" },
      { path: "theme.json", line: 3, rule: "supports.b2b" },
    ])
    expect(checkManifest(manifest({ supports: { b2b: true } }))).toEqual([
      { path: "theme.json", line: 1, rule: "engine" },
    ])
    expect(checkManifest(manifest({ engine: "*" }))).toEqual([
      { path: "theme.json", line: 1, rule: "supports.b2b" },
    ])
  })
})

describe("satisfiesEngine", () => {
  it.each([
    ["1.4.2", "^1.0.0", true],
    ["2.0.0", "^1.0.0", false],
    ["0.3.1", "^0.3.0", true],
    ["0.4.0", "^0.3.0", false],
    ["1.2.9", "~1.2.0", true],
    ["1.3.0", "~1.2.0", false],
    ["3.0.0", ">=1.0.0", true],
    ["0.9.0", ">=1.0.0", false],
    ["1.0.0", "1.0.0", true],
    ["1.0.1", "1.0.0", false],
    ["1.0.0", "*", true],
    ["1.0.0", "latest", false],
    ["1.0.0", "^1.0", false],
  ])("%s in %s is %s", (version, range, expected) => {
    expect(satisfiesEngine(version, range)).toBe(expected)
  })
})
