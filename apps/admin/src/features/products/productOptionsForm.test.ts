import { describe, expect, it } from "vitest"
import { emptyProduct, toCreateInput, validate } from "./productFormState"
import {
  freshCode,
  type OptionDraft,
  optionsProblem,
  splitValues,
  tooMany,
  withName,
  withValues,
} from "./productOptionsForm"
import { carryOver, draftVariants, toDetail, withFinalCodes } from "./variants/draftVariants"

const option = (name: string, ...values: string[]): OptionDraft =>
  withValues({ code: freshCode(name, []), name, values: [] }, values)
const ids = (...options: OptionDraft[]) => draftVariants(toDetail(options))

describe("options while they are edited", () => {
  it("adds values once, and keeps a comma inside a quoted one", () => {
    expect(splitValues('"1,5 L", 15", 2 L, ')).toEqual(["1,5 L", '15"', "2 L"])
    expect(option("Size", "Small", "Large", "small").values).toEqual([
      { code: "small", name: "Small" },
      { code: "large", name: "Large" },
    ])
  })

  it("keeps the key of what is renamed, and never gives two the same", () => {
    const size = withName(option("Size", "S", "M"), "s", "XS")
    expect(size.values[0]).toEqual({ code: "s", name: "XS" })
    expect(withValues(size, ["S"]).values[2]).toEqual({ code: "s-2", name: "S" })
    expect(withName(size, "s", "m")).toBe(size)
    expect(withFinalCodes(toDetail([size]))[0]?.values[0]).toMatchObject({ code: "xs" })
  })

  it("says why options cannot make variants", () => {
    expect(optionsProblem([option(" ", "S")])).toMatch("a name")
    expect(optionsProblem([option("Size")])).toMatch("at least one value")
    expect(optionsProblem([option("Size", "S"), option("size", "M")])).toMatch("same name")
    const many = Array.from({ length: 11 }, (_, i) => `v${i}`)
    expect(tooMany([option("A", ...many), option("B", ...many)])).toMatch("121 variants")
    expect(optionsProblem([option("Size", "S")])).toBeNull()
  })
})

describe("variants of a product that is not stored", () => {
  it("makes one per combination, and a single one without values", () => {
    expect(ids(option("Size", "S", "M"), option("Color", "Red")).map((item) => item.sku)).toEqual([
      "S / Red",
      "M / Red",
    ])
    expect(ids(option("Size"))).toHaveLength(1)
  })

  it("hands over what was typed: all of it once, price and details to the others", () => {
    const moves = (before: OptionDraft[], after: OptionDraft[]) =>
      carryOver(ids(...before), ids(...after)).map(({ from, to, whole }) => [from, to.sku, whole])
    const color = option("Color", "Blue")
    expect(moves([], [option("Color", "Blue", "Gray")])).toEqual([
      ["new", "Blue", true],
      ["new", "Gray", false],
    ])
    expect(moves([color], [option("Color", "Blue", "Gray")])).toEqual([
      ["new|color%3Dblue", "Gray", false],
    ])
    expect(moves([option("Color", "Blue", "Gray")], [color, option("Size", "S", "M")])).toEqual([
      ["new|color%3Dblue", "Blue / S", true],
      ["new|color%3Dblue", "Blue / M", false],
    ])
  })
})

it("says what is wrong in plain words", () => {
  const input = toCreateInput(emptyProduct(["en"]), { variants: [{ taxCategoryCode: "standard" }] })
  input.translations = [{ lang: "en", name: "" }]
  expect(validate(input, "create").translations).toBe("This field is required.")
})
