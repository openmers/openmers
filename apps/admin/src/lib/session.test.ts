import { describe, expect, it } from "vitest"
import { safeRedirect } from "./session"

describe("safeRedirect", () => {
  it("keeps same-app paths", () => {
    expect(safeRedirect("/ok")).toBe("/ok")
    expect(safeRedirect("/orders?x=1")).toBe("/orders?x=1")
  })

  it("rejects protocol-relative, backslash and absolute targets", () => {
    expect(safeRedirect("//evil.example")).toBe("/")
    expect(safeRedirect("/\\evil.example")).toBe("/")
    expect(safeRedirect("https://evil.example")).toBe("/")
    expect(safeRedirect("http://evil.example")).toBe("/")
    expect(safeRedirect(undefined)).toBe("/")
  })
})
