import { describe, expect, it } from "vitest"
import type { MenuItemInput } from "./types"
import { flattenMenuItems, normalizeMenuHandle } from "./validation"

const item = (label: string, children?: MenuItemInput[]): MenuItemInput => ({
  label,
  targetType: "url",
  target: "/x",
  children,
})

describe("menu validation", () => {
  it("rejects depth 4 and accepts depth 3", () => {
    expect(() => flattenMenuItems([item("a", [item("b", [item("c")])])])).not.toThrow()
    expect(() => flattenMenuItems([item("a", [item("b", [item("c", [item("d")])])])])).toThrow(
      /depth/,
    )
  })

  it("rejects more than 100 items", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => item(`i${i}`))
    expect(flattenMenuItems(many(100))).toHaveLength(100)
    expect(() => flattenMenuItems(many(101))).toThrow(/more than 100/)
  })

  it("rejects javascript: and protocol-relative urls", () => {
    for (const target of ["javascript:alert(1)", "//evil.example", "ftp://x"]) {
      expect(() => flattenMenuItems([{ label: "a", targetType: "url", target }])).toThrow(/url/)
    }
    expect(() =>
      flattenMenuItems([{ label: "a", targetType: "url", target: "https://ok.example" }]),
    ).not.toThrow()
  })

  it("rejects site paths with backslashes or control characters", () => {
    const check = (target: string) => () =>
      flattenMenuItems([{ label: "a", targetType: "url", target }])
    for (const target of [
      "/\\evil.com",
      "/\t/evil.com",
      "/a\n/b",
      "/a b",
      "//evil.com",
      "javascript:x",
    ]) {
      expect(check(target)).toThrow(expect.objectContaining({ code: "INVALID_INPUT" }))
    }
    for (const target of ["/ok/path", "https://ok.example"]) expect(check(target)).not.toThrow()
  })

  it("rejects empty and 121-character labels", () => {
    expect(() => flattenMenuItems([item("   ")])).toThrow(/label/)
    expect(() => flattenMenuItems([item("x".repeat(121))])).toThrow(/label/)
    expect(() => flattenMenuItems([item("x".repeat(120))])).not.toThrow()
  })

  it("trims handles and rejects invalid ones", () => {
    expect(normalizeMenuHandle("  main-menu ")).toBe("main-menu")
    expect(() => normalizeMenuHandle("Main")).toThrow()
    expect(() => normalizeMenuHandle("a".repeat(41))).toThrow()
  })

  it("flattens parents before children with paths and positions", () => {
    const flat = flattenMenuItems([item("a", [item("a1"), item("a2")]), item("b")])
    expect(flat.map((f) => [f.label, f.path, f.position])).toEqual([
      ["a", [0], 0],
      ["a1", [0, 0], 0],
      ["a2", [0, 1], 1],
      ["b", [1], 1],
    ])
  })
})
