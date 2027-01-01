import { describe, expect, it } from "vitest"
import { CartError } from "../types"
import { lineKey } from "./lineKey"
import { normalizeText } from "./normalize"
import { effectiveDefinition } from "./schema"
import { surchargePerUnit } from "./surcharge"
import { validatePersonalization } from "./validate"

const PRODUCT = {
  enabled: true,
  fields: [
    { key: "engraving", type: "text", maxLength: 10, pattern: "[A-Za-z ]+" },
    { key: "note", type: "text", maxLength: 50, multiline: true },
    { key: "color", type: "select", options: ["gold", "silver"], required: true },
    { key: "artwork", type: "image", maxBytes: 1000, mime: ["image/png"] },
    { key: "wrap", type: "boolean" },
  ],
  surcharge: [
    { when: "engraving", amount: { USD: 1000, EUR: 900 } },
    { when: "artwork", percent: 5 },
  ],
}
const def = effectiveDefinition(PRODUCT, null)
const reason = (fn: () => unknown) => {
  try {
    fn()
  } catch (e) {
    const err = e as { code: string; field?: { reason: string } }
    return err.field ? err.field.reason : err.code
  }
  return "ok"
}

describe("personalization", () => {
  it("definition: variant inherits or disables; malformed counts as disabled", () => {
    expect(def?.fields).toHaveLength(5)
    expect(effectiveDefinition(PRODUCT, { enabled: false })).toBeNull()
    expect(effectiveDefinition({ enabled: true, fields: [] }, null)).toBeNull()
    expect(effectiveDefinition(null, null)).toBeNull()
  })

  it("rejects personalization on a disabled variant, accepts empty input", () => {
    expect(reason(() => validatePersonalization(null, { engraving: "x" }))).toBe(
      "PERSONALIZATION_NOT_ALLOWED",
    )
    expect(validatePersonalization(null, {})).toBeNull()
    expect(validatePersonalization(null, undefined)).toBeNull()
  })

  it("rule violations are field-coded", () => {
    const v = (input: Record<string, unknown>) =>
      reason(() => validatePersonalization(def, { color: "gold", ...input }))
    expect(reason(() => validatePersonalization(def, {}))).toBe("REQUIRED")
    expect(v({ unknown: "x" })).toBe("UNKNOWN_FIELD")
    expect(v({ engraving: "abcdefghijk" })).toBe("MAX_LENGTH")
    expect(v({ engraving: "abc1" })).toBe("PATTERN")
    expect(v({ color: "red" })).toBe("INVALID_OPTION")
    expect(v({ engraving: 5 })).toBe("INVALID_TYPE")
    expect(v({ artwork: "med_X" })).toBe("MEDIA_NOT_FOUND")
    const media = (mime: string, bytes: number) => () => ({ mime, bytes })
    const img = (m: () => { mime: string; bytes: number }) =>
      reason(() => validatePersonalization(def, { color: "gold", artwork: "med_X" }, m))
    expect(img(media("image/gif", 10))).toBe("MIME")
    expect(img(media("image/png", 5000))).toBe("TOO_LARGE")
    expect(img(media("image/png", 10))).toBe("ok")
  })

  it("normalize: NFC, control characters, trim; HTML stays plain text", () => {
    expect(normalizeText("  é\u0007 ")).toBe("é")
    expect(normalizeText("a\r\nb", true)).toBe("a\nb")
    expect(normalizeText("a\nb")).toBe("ab")
    expect(normalizeText("a‮b")).toBe("ab")
    const out = validatePersonalization(def, { color: "gold", note: "<b>hi</b>" })
    expect(out).toEqual({ color: "gold", note: "<b>hi</b>" })
  })

  it("empty field is not stored and triggers no surcharge", () => {
    const out = validatePersonalization(def, { color: "gold", engraving: "  ", wrap: false })
    expect(out).toEqual({ color: "gold" })
    expect(surchargePerUnit(def, out, 5000, "USD")).toBe(0)
  })

  it("surcharge: fixed per currency + percent of list price; null without the currency", () => {
    const value = { color: "gold", engraving: "Ada", artwork: "med_X" } as const
    expect(surchargePerUnit(def, value, 5000, "USD")).toBe(1000 + 250)
    expect(surchargePerUnit(def, value, 5000, "EUR")).toBe(900 + 250)
    expect(surchargePerUnit(def, value, 5000, "TRY")).toBeNull()
  })

  it("line_key: same personalization same key, different differs; empty is ''", async () => {
    const a = await lineKey({ engraving: "Ada", color: "gold" })
    expect(a).toMatch(/^[0-9a-f]{32}$/)
    expect(await lineKey({ color: "gold", engraving: "Ada" })).toBe(a)
    expect(await lineKey({ color: "gold", engraving: "Ece" })).not.toBe(a)
    expect(await lineKey(null)).toBe("")
    expect(await lineKey({})).toBe("")
  })
})

// Raw definitions bypass the schema so edge cases it would reject can still be exercised.
type Def = Parameters<typeof validatePersonalization>[0]
const raw = (fields: Record<string, unknown>[]) => ({ enabled: true, fields }) as unknown as Def

describe("personalization edge cases", () => {
  it("maxLength counts code points, so emoji count once", () => {
    const d = raw([{ key: "t", type: "text", maxLength: 3, multiline: false }])
    expect(validatePersonalization(d, { t: "😀😀😀" })).toEqual({ t: "😀😀😀" })
    expect(reason(() => validatePersonalization(d, { t: "😀😀😀😀" }))).toBe("MAX_LENGTH")
  })

  it("multiline keeps line breaks and normalizes CR; single line drops them", () => {
    const multi = validatePersonalization(def, { color: "gold", note: " a\r\nb\rc\u0007 " })
    expect(multi).toEqual({ color: "gold", note: "a\nb\nc" })
    const single = validatePersonalization(def, { color: "gold", engraving: "Ab\r\nCd" })
    expect(single).toEqual({ color: "gold", engraving: "AbCd" })
  })

  it("image: null bytes or null mime fail the configured checks", () => {
    const d = raw([{ key: "img", type: "image", maxBytes: 100, mime: ["image/png"] }])
    const run = (info: { mime: string | null; bytes: number | null }) =>
      reason(() => validatePersonalization(d, { img: "med_1" }, () => info))
    expect(run({ mime: "image/png", bytes: null })).toBe("TOO_LARGE")
    expect(run({ mime: null, bytes: 10 })).toBe("MIME")
    const open = raw([{ key: "img", type: "image" }])
    const out = validatePersonalization(open, { img: "med_1" }, () => ({ mime: null, bytes: null }))
    expect(out).toEqual({ img: "med_1" })
  })

  it("image: maxBytes 0 allows only empty files (the schema rejects 0 upfront)", () => {
    const d = raw([{ key: "img", type: "image", maxBytes: 0 }])
    const run = (bytes: number) =>
      reason(() => validatePersonalization(d, { img: "m" }, () => ({ mime: "x", bytes })))
    expect(run(0)).toBe("ok")
    expect(run(1)).toBe("TOO_LARGE")
    const parsed = effectiveDefinition(
      { enabled: true, fields: [{ key: "img", type: "image", maxBytes: 0 }] },
      null,
    )
    expect(parsed).toBeNull()
  })

  it("a broken pattern raises INVALID_INPUT instead of a field reason", () => {
    const d = raw([{ key: "t", type: "text", maxLength: 10, pattern: "([a-z" }])
    expect(reason(() => validatePersonalization(d, { t: "abc" }))).toBe("INVALID_INPUT")
  })

  it("boolean false is dropped; non-boolean is a type error", () => {
    const d = raw([{ key: "gift", type: "boolean" }])
    expect(validatePersonalization(d, { gift: false })).toBeNull()
    expect(validatePersonalization(d, { gift: true })).toEqual({ gift: true })
    expect(reason(() => validatePersonalization(d, { gift: "yes" }))).toBe("INVALID_TYPE")
  })

  it("required fields that normalize to empty are REQUIRED", () => {
    const d = raw([
      { key: "t", type: "text", maxLength: 10, required: true },
      { key: "b", type: "boolean", required: true },
    ])
    expect(reason(() => validatePersonalization(d, { t: " \u200B ", b: true }))).toBe("REQUIRED")
    expect(reason(() => validatePersonalization(d, { t: "x", b: false }))).toBe("REQUIRED")
    expect(reason(() => validatePersonalization(d, null))).toBe("REQUIRED")
  })

  it("typed answers are checked by their type", () => {
    const check = (field: object, value: string) => {
      const typed = effectiveDefinition({ enabled: true, fields: [{ key: "a", ...field }] }, null)
      return () => validatePersonalization(typed, { a: value })
    }
    for (const [field, good, bad] of [
      [{ type: "integer", min: 1, max: 9 }, "9", "10"],
      [{ type: "integer" }, "-3", "1.5"],
      [{ type: "decimal" }, "1.5", "1,5"],
      [{ type: "date" }, "2026-02-28", "2026-02-30"],
      [{ type: "dateTime" }, "2026-02-28T09:30", "2026-02-28T25:00"],
      [{ type: "email" }, "a@b.co", "a@b"],
      [{ type: "url" }, "https://a.example", "javascript:alert(1)"],
      [{ type: "color" }, "#1a2B3c", "red"],
    ] as const) {
      expect(check(field, good)()).toEqual({ a: good })
      expect(check(field, bad)).toThrow(CartError)
    }
  })
})
