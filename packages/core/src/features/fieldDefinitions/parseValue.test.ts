import { describe, expect, it } from "vitest"
import { parseFieldValue } from "./parseValue"
import type { FieldRules, FieldType } from "./types"

const parse = (
  type: FieldType,
  raw: unknown,
  extra: { list?: boolean; translated?: boolean; rules?: FieldRules } = {},
) => parseFieldValue({ type, list: false, translated: false, rules: {}, ...extra }, raw)

const refused = { ok: false }

describe("parseFieldValue", () => {
  it.each([
    ["text", " Cotton ", "Cotton"],
    ["text", "  ", null],
    ["integer", 3, 3],
    ["decimal", 1.5, 1.5],
    ["boolean", false, false],
    ["date", "2026-02-28", "2026-02-28"],
    ["dateTime", 1_700_000_000_000, 1_700_000_000_000],
    ["url", "https://a.example/x", "https://a.example/x"],
    ["color", "#1a2B3c", "#1a2B3c"],
    ["weight", { value: 1.2, unit: "kg" }, { value: 1.2, unit: "kg" }],
    ["rating", 5, 5],
    ["richText", "<p>a</p><script>x</script>", "<p>a</p>"],
  ] as const)("keeps a %s", (type, raw, value) => {
    expect(parse(type, raw)).toEqual({ ok: true, value })
  })

  it.each([
    ["text", "a\nb"],
    ["text", 1],
    ["integer", 1.5],
    ["integer", "3"],
    ["decimal", Number.NaN],
    ["boolean", "yes"],
    ["date", "2026-02-31"],
    ["dateTime", "2026-02-01"],
    ["url", "javascript:alert(1)"],
    ["color", "red"],
    ["weight", 5],
    ["weight", { value: 1, unit: "cm" }],
    ["weight", { value: -1, unit: "kg" }],
    ["rating", 6],
  ] as const)("refuses a wrong %s: %j", (type, raw) => {
    expect(parse(type, raw)).toMatchObject(refused)
  })

  it("applies the limits and choices of the field", () => {
    expect(parse("integer", 11, { rules: { max: 10 } })).toMatchObject(refused)
    expect(parse("text", "abc", { rules: { min: 4 } })).toMatchObject(refused)
    expect(parse("text", "Wool", { rules: { choices: ["Linen"] } })).toMatchObject(refused)
    expect(parse("text", "Linen", { rules: { choices: ["Linen"] } }).ok).toBe(true)
  })

  it("checks every entry of a list and drops the empty ones", () => {
    expect(parse("text", ["a", ""], { list: true })).toEqual({ ok: true, value: ["a"] })
    expect(parse("integer", [1, "2"], { list: true })).toMatchObject(refused)
    expect(parse("text", "a", { list: true })).toMatchObject(refused)
  })

  it("takes a translated text per language only", () => {
    const translated = { translated: true }
    expect(parse("text", { en: "Cotton", tr: "" }, translated)).toEqual({
      ok: true,
      value: { en: "Cotton" },
    })
    expect(parse("text", "Cotton", translated)).toMatchObject(refused)
  })
})
