import { describe, expect, it } from "vitest"
import {
  emptyPersonalizationField,
  type PersonalizationFieldValues,
  type PersonalizationValues,
  personalizationChanged,
  toPersonalizationPatch,
  toPersonalizationValues,
} from "./personalizationForm"
import { personalizationError } from "./personalizationProblem"

function edit(
  value: PersonalizationValues,
  index: number,
  patch: Partial<PersonalizationFieldValues>,
) {
  const current = value.fields[index]
  if (current) value.fields[index] = { ...current, ...patch }
}

const textField = {
  key: "engraving",
  label: { en: "Engraving", tr: "Kazıma" },
  type: "text",
  required: true,
  maxLength: 120,
  multiline: true,
  pattern: "^[A-Z]+$",
  customizesGoods: true,
}

const stored = {
  enabled: true,
  fields: [
    textField,
    { key: "size", type: "select", options: ["Small", "Large"], customizesGoods: true },
    { key: "photo", type: "image", maxBytes: 2048, mime: ["image/png"], customizesGoods: true },
    { key: "gift", type: "boolean", customizesGoods: false },
  ],
  surcharge: [{ when: "engraving", percent: 10 }],
}

describe("toPersonalizationValues", () => {
  it("reads localized labels and keeps the source field for later merging", () => {
    const value = toPersonalizationValues(stored, "tr")

    expect(value.enabled).toBe(true)
    expect(value.fields).toHaveLength(4)
    expect(value.fields[0]).toMatchObject({
      key: "engraving",
      label: "Kazıma",
      type: "text",
      required: true,
      maxLength: "120",
      multiline: true,
    })
    expect(value.fields[1]).toMatchObject({ type: "select", options: ["Small", "Large"] })
    expect(value.fields[1]?.source).toBe(stored.fields[1])
  })

  it("treats disabled, missing and malformed definitions as off", () => {
    expect(toPersonalizationValues({ enabled: false })).toEqual({ enabled: false, fields: [] })
    expect(toPersonalizationValues(null)).toEqual({ enabled: false, fields: [] })
    expect(toPersonalizationValues({ enabled: true, fields: "nope" })).toEqual({
      enabled: false,
      fields: [],
    })
  })
})

describe("toPersonalizationPatch", () => {
  it("preserves server-only properties while applying edits", () => {
    const value = toPersonalizationValues(stored, "en")
    edit(value, 0, { multiline: false, maxLength: "300", label: "Engraving!" })
    edit(value, 1, { options: ["Small", " Medium", "Large", ""], required: true })
    edit(value, 2, { label: "Photo" })

    const patch = toPersonalizationPatch(value, stored, "en")
    const fields = patch.fields as Record<string, unknown>[]

    expect(patch.surcharge).toEqual(stored.surcharge)
    expect(fields[0]).toMatchObject({
      label: { en: "Engraving!", tr: "Kazıma" },
      maxLength: 300,
      multiline: false,
      pattern: "^[A-Z]+$",
      customizesGoods: true,
    })
    expect(fields[1]).toMatchObject({ options: ["Small", "Medium", "Large"], required: true })
    expect(fields[2]).toMatchObject({
      label: "Photo",
      maxBytes: 2048,
      mime: ["image/png"],
      customizesGoods: true,
    })
    expect(fields[3]).toMatchObject({ type: "boolean", customizesGoods: false })
  })

  it("names new fields after their labels and never twice the same", () => {
    const labels = ["Kazıma metni", "Kazıma metni", "Engraving", "نص", "2. satır"]
    const fields = labels.map((label) => ({ ...emptyPersonalizationField(), label }))
    const value = { enabled: true, fields: [...toPersonalizationValues(stored).fields, ...fields] }
    const patch = toPersonalizationPatch(value, stored, "tr").fields as { key: string }[]
    expect(patch.slice(4).map(({ key }) => key)).toEqual([
      "kazima_metni",
      "kazima_metni_2",
      "engraving_2",
      expect.stringMatching(/^[a-z][a-z0-9_]*$/),
      "field",
    ])
  })

  it("clears the definition when disabled", () => {
    const value = toPersonalizationValues(stored, "en")
    value.enabled = false
    expect(toPersonalizationPatch(value, stored, "en")).toEqual({ enabled: false })
  })

  it("drops properties that do not belong to the chosen type", () => {
    const value = toPersonalizationValues(stored, "en")
    edit(value, 1, { type: "image" })

    const fields = toPersonalizationPatch(value, stored, "en").fields as Record<string, unknown>[]
    expect(fields[1]).not.toHaveProperty("options")
    expect(fields[1]).not.toHaveProperty("maxLength")
    expect(fields[1]).toMatchObject({ type: "image", customizesGoods: true })
  })
})

describe("personalizationChanged", () => {
  it("does not write a disabled definition over a missing one", () => {
    const off = { enabled: false, fields: [] }
    expect(personalizationChanged(off, null)).toBe(false)
    expect(personalizationChanged(off, { enabled: true, fields: [] })).toBe(true)
    expect(personalizationChanged({ ...off, enabled: true }, null)).toBe(true)
  })
})

describe("personalizationError", () => {
  const base = () => ({ enabled: true, fields: [{ ...emptyPersonalizationField() }] })

  it("accepts a valid definition", () => {
    const value = base()
    edit(value, 0, { key: "engraving", maxLength: "250" })
    expect(personalizationError(value)).toBeNull()
  })

  it("rejects a missing label, empty selects and out-of-range lengths", () => {
    expect(personalizationError(base())).toMatch(/write a label/)

    const noOptions = base()
    edit(noOptions, 0, { key: "size", type: "select" })
    expect(personalizationError(noOptions)).toMatch(/at least one option/)

    const badLength = base()
    edit(badLength, 0, { key: "text", maxLength: "0" })
    expect(personalizationError(badLength)).toMatch(/max length/)
  })

  it("rejects an unsafe stored pattern", () => {
    const nested = toPersonalizationValues(stored, "en")
    const row = nested.fields[0]
    if (!row) throw new Error("missing field")
    row.source = { ...textField, pattern: "(a+)+" }
    expect(personalizationError(nested)).toMatch(/nested quantifiers/)

    const backref = toPersonalizationValues(stored, "en")
    const backrefRow = backref.fields[0]
    if (!backrefRow) throw new Error("missing field")
    backrefRow.source = { ...textField, pattern: "(a)\\1" }
    expect(personalizationError(backref)).toMatch(/backreferences/)

    const valid = toPersonalizationValues(
      { ...stored, fields: [{ ...textField, pattern: "^[A-Z]{3}$" }] },
      "en",
    )
    expect(personalizationError(valid)).toBeNull()
  })

  it("rejects an enabled definition without fields", () => {
    expect(personalizationError({ enabled: true, fields: [] })).toMatch(/at least one field/)
  })
})

describe("extra price of a field", () => {
  const field = { key: "gift", type: "boolean" }
  const roundTrip = (surcharge: unknown[]) => {
    const raw = { enabled: true, fields: [field], surcharge }
    return toPersonalizationPatch(toPersonalizationValues(raw), raw).surcharge
  }

  it("keeps amounts per currency, percentages and rules the form cannot show", () => {
    expect(roundTrip([{ when: "gift", amount: 500, currency: "USD" }])).toEqual([
      { when: "gift", amount: { USD: 500 } },
    ])
    for (const rules of [
      [{ when: "gift", amount: { USD: 500, JPY: 700 } }],
      [{ when: "gift", percent: 10 }],
      [
        { when: "gift", percent: 10 },
        { when: "gift", amount: { USD: 5 } },
      ],
    ]) {
      expect(roundTrip(rules)).toEqual(rules)
    }
  })

  it("follows a renamed field and leaves with a removed one", () => {
    const raw = { enabled: true, fields: [field], surcharge: [{ when: "gift", percent: 10 }] }
    const value = toPersonalizationValues(raw)
    const renamed = { ...value, fields: value.fields.map((row) => ({ ...row, key: "wrap" })) }
    expect(toPersonalizationPatch(renamed, raw).surcharge).toEqual([{ when: "wrap", percent: 10 }])
    expect(toPersonalizationPatch({ ...value, fields: [] }, raw).surcharge).toEqual([])
  })

  it("refuses an empty amount and a percentage over 100", () => {
    const value = toPersonalizationValues({ enabled: true, fields: [field] })
    const withExtra = (surcharge: (typeof value.fields)[number]["surcharge"]) =>
      personalizationError({ ...value, fields: value.fields.map((r) => ({ ...r, surcharge })) })
    expect(withExtra({ kind: "none" })).toBeNull()
    expect(withExtra({ kind: "amount", amounts: { USD: "" } })).not.toBeNull()
    expect(withExtra({ kind: "percent", percent: "101" })).not.toBeNull()
    expect(withExtra({ kind: "amount", amounts: { USD: "5" } })).toBeNull()
  })
})
