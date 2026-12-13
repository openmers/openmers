import { describe, expect, it } from "vitest"
import { sanitizeFileName } from "./fileName"

describe("sanitizeFileName", () => {
  it("keeps only the basename for either separator", () => {
    expect(sanitizeFileName("../brand/logo.png")).toBe("logo.png")
    expect(sanitizeFileName("C:\\Users\\ada\\report.pdf")).toBe("report.pdf")
  })

  it("removes control characters and edge whitespace", () => {
    expect(sanitizeFileName("  bad\u0000name.txt ")).toBe("badname.txt")
  })

  it("returns null for an empty or dot-only name", () => {
    expect(sanitizeFileName(undefined)).toBeNull()
    expect(sanitizeFileName("")).toBeNull()
    expect(sanitizeFileName("..")).toBeNull()
    expect(sanitizeFileName("a/.")).toBeNull()
  })

  it("caps long names", () => {
    expect(sanitizeFileName("x".repeat(300))).toHaveLength(255)
  })
})
