import { describe, expect, it } from "vitest"
import { unguardCsvCell } from "./csvGuard"

describe("unguardCsvCell", () => {
  it("drops the export quote before risky formula prefixes", () => {
    expect(unguardCsvCell("'=SUM(A1)")).toBe("=SUM(A1)")
    expect(unguardCsvCell("'+1")).toBe("+1")
    expect(unguardCsvCell("'-1")).toBe("-1")
    expect(unguardCsvCell("'@name")).toBe("@name")
    expect(unguardCsvCell("'\trow")).toBe("\trow")
    expect(unguardCsvCell("'\rrow")).toBe("\rrow")
  })

  it("leaves plain values and unquoted risky values unchanged", () => {
    expect(unguardCsvCell("hello")).toBe("hello")
    expect(unguardCsvCell("=SUM(A1)")).toBe("=SUM(A1)")
    expect(unguardCsvCell("'hello")).toBe("'hello")
    expect(unguardCsvCell("'")).toBe("'")
    expect(unguardCsvCell("''=x")).toBe("''=x")
  })
})
