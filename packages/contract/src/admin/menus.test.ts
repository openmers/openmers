import { describe, expect, it } from "vitest"
import { menuSetInputSchema } from "./menus"

const item = (label: string, children?: unknown[]) => ({
  label,
  targetType: "url" as const,
  target: "/x",
  ...(children ? { children } : {}),
})

describe("menu set contract bounds", () => {
  it("accepts a normal nested tree", () => {
    const result = menuSetInputSchema.safeParse({
      handle: "main",
      title: "Main",
      items: [item("Root", [item("Child", [item("Grandchild")])])],
    })
    expect(result.success).toBe(true)
  })

  it("rejects a tree deeper than three levels", () => {
    const result = menuSetInputSchema.safeParse({
      handle: "main",
      title: "Main",
      items: [item("L1", [item("L2", [item("L3", [item("L4")])])])],
    })
    expect(result.success).toBe(false)
  })

  it("rejects a tree with more than 100 total items", () => {
    const result = menuSetInputSchema.safeParse({
      handle: "main",
      title: "Main",
      items: Array.from({ length: 100 }, (_, i) => item(`Item ${i}`, [item("Child")])),
    })
    expect(result.success).toBe(false)
  })
})
