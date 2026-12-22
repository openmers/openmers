import { describe, expect, it } from "vitest"
import { emptyProduct, toCreateInput, validate } from "./productFormState"
import { newVariantsHint, optionsProblem, toOptionRows, toOptions } from "./productOptionsForm"

const form = (sku: string, options: { name: string; values: string }[]) => {
  const values = emptyProduct(["en"])
  return {
    ...values,
    sku,
    options,
    translations: values.translations.map((item) => ({ ...item, name: "Shirt" })),
  }
}

describe("product options form", () => {
  it("makes one variant per combination, with the typed SKU as the start of each", () => {
    const input = toCreateInput(
      form("SH", [
        { name: "Size", values: "Small, Large, small, " },
        { name: "Color", values: "Red" },
        { name: " ", values: "" },
      ]),
    )
    expect(input.options?.[0]).toEqual({
      code: "size",
      name: "Size",
      values: [
        { code: "small", name: "Small" },
        { code: "large", name: "Large" },
      ],
    })
    expect(input.variants.map((variant) => variant.sku)).toEqual(["SH-SMALL-RED", "SH-LARGE-RED"])
    expect(validate(input, "create")).toEqual({})
  })

  it("keeps the codes of stored options and values through a rename and an addition", () => {
    const stored = [
      { code: "opt1", name: "Size", position: 0, values: [{ code: "sm", name: "S", position: 0 }] },
    ]
    const rows = toOptionRows(stored).map((row) => ({ ...row, name: "Fit", values: "S, XL" }))
    expect(toOptions(rows, stored)).toEqual([
      {
        code: "opt1",
        name: "Fit",
        values: [
          { code: "sm", name: "S" },
          { code: "xl", name: "XL" },
        ],
      },
    ])
  })

  it("keeps a comma inside a quoted value, both ways", () => {
    const values = ["1,5 L", '15"', "2 L"].map((name, position) => ({
      code: `v${position}`,
      name,
      position,
    }))
    const stored = [{ code: "size", name: "Size", position: 0, values }]
    const rows = toOptionRows(stored)
    expect(rows[0]?.values).toBe('"1,5 L", 15", 2 L')
    expect(toOptions(rows, stored)[0]?.values).toEqual(
      values.map(({ code, name }) => ({ code, name })),
    )
  })

  it("announces the variants only once the rows are complete", () => {
    expect(newVariantsHint([{ name: "Size", values: "" }])).toBeUndefined()
    expect(newVariantsHint([{ name: "Size", values: "S,M" }])).toMatch("2 variants")
  })

  it("leaves the SKU to the server when none is typed", () => {
    const input = toCreateInput(form(" ", []))
    expect(input.variants).toEqual([{ taxCategoryCode: "standard" }])
    expect(validate(input, "create")).toEqual({})
  })

  it("explains rows that cannot make variants", () => {
    const problem = (...rows: [string, string][]) =>
      optionsProblem(toOptions(rows.map(([name, values]) => ({ name, values }))))
    expect(problem(["", "S"])).toMatch("a name")
    expect(problem(["Size", " , "])).toMatch("at least one value")
    expect(problem(["Size", "S"], ["size", "M"])).toMatch("same name")
    const many = Array.from({ length: 11 }, (_, i) => `v${i}`).join(",")
    expect(problem(["A", many], ["B", many])).toMatch("121 variants")
    expect(problem(["Size", "S"])).toBeNull()
  })

  it("says what is wrong in plain words", () => {
    const input = toCreateInput(form("", []))
    input.translations = input.translations.map((item) => ({ ...item, name: "" }))
    expect(validate(input, "create").translations).toBe("This field is required.")
  })
})
