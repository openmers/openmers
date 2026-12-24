import { describe, expect, it } from "vitest"
import { type DraftItem, hasErrors, isAllowedUrl, moveItem, validateDraft } from "./menuTree"

function item(id: string, extra: Partial<DraftItem> = {}): DraftItem {
  return {
    id,
    label: "Home",
    targetType: "url",
    target: "/",
    broken: false,
    children: [],
    ...extra,
  }
}

describe("isAllowedUrl", () => {
  it("allows http, https and site-relative paths", () => {
    expect(isAllowedUrl("https://example.com")).toBe(true)
    expect(isAllowedUrl("http://example.com")).toBe(true)
    expect(isAllowedUrl("/products")).toBe(true)
  })

  it("rejects protocol-relative and other schemes", () => {
    expect(isAllowedUrl("//evil.com")).toBe(false)
    expect(isAllowedUrl("javascript:alert(1)")).toBe(false)
    expect(isAllowedUrl("mailto:a@b.c")).toBe(false)
    expect(isAllowedUrl("products")).toBe(false)
  })
})

describe("moveItem", () => {
  it("swaps with a sibling at the offset", () => {
    const items = [item("a"), item("b"), item("c")]
    expect(moveItem(items, "a", 1).map((i) => i.id)).toEqual(["b", "a", "c"])
    expect(moveItem(items, "c", -1).map((i) => i.id)).toEqual(["a", "c", "b"])
  })

  it("leaves the list unchanged at the boundaries", () => {
    const items = [item("a"), item("b")]
    expect(moveItem(items, "a", -1).map((i) => i.id)).toEqual(["a", "b"])
    expect(moveItem(items, "b", 1).map((i) => i.id)).toEqual(["a", "b"])
  })

  it("moves inside children when not found at the top level", () => {
    const items = [item("a", { children: [item("x"), item("y")] })]
    expect(moveItem(items, "x", 1)[0]?.children.map((i) => i.id)).toEqual(["y", "x"])
  })
})

describe("validateDraft", () => {
  it("accepts a valid tree", () => {
    const errors = validateDraft("Main", [item("a", { children: [item("b")] })])
    expect(errors).toEqual({ items: {} })
    expect(hasErrors(errors)).toBe(false)
  })

  it("validates the title", () => {
    expect(validateDraft("  ", []).title).toBe("Title is required.")
    expect(validateDraft("x".repeat(201), []).title).toBe("Title is too long.")
  })

  it("reports item label and target errors", () => {
    const errors = validateDraft("Main", [
      item("a", { label: " " }),
      item("b", { label: "x".repeat(121) }),
      item("c", { target: "" }),
      item("d", { target: "javascript:alert(1)" }),
      item("e", { target: "x".repeat(2049) }),
      item("f", { targetType: "product", target: "x".repeat(65) }),
    ])
    expect(errors.items).toEqual({
      a: "Label is required.",
      b: "Label is too long.",
      c: "Target is required.",
      d: "Use https://, http:// or a site-relative path.",
      e: "URL is too long.",
      f: "Product id is too long.",
    })
  })

  it("enforces the maximum depth and item count", () => {
    const deep = item("a", {
      children: [item("b", { children: [item("c", { children: [item("d")] })] })],
    })
    expect(validateDraft("Main", [deep]).form).toBe("Menus can be at most 3 levels deep.")

    const many = Array.from({ length: 101 }, (_, i) => item(`i${i}`))
    expect(validateDraft("Main", many).form).toBe("A menu can have at most 100 items.")
  })
})
