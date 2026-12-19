import { describe, expect, it } from "vitest"
import { MENU_PAGE_DEFAULT, MENU_PAGE_MAX, pageSize } from "./listMenus"

describe("listMenus pageSize", () => {
  it("defaults, truncates and clamps", () => {
    expect(pageSize(undefined)).toBe(MENU_PAGE_DEFAULT)
    expect(pageSize(10.9)).toBe(10)
    expect(pageSize(0.5)).toBe(1)
    expect(pageSize(-5)).toBe(1)
    expect(pageSize(MENU_PAGE_MAX + 1)).toBe(MENU_PAGE_MAX)
  })

  it("uses the default for NaN and infinite limits", () => {
    for (const limit of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(pageSize(limit)).toBe(MENU_PAGE_DEFAULT)
    }
  })
})
