import { Bell, Package } from "@openmers/ui/icons"
import { describe, expect, it } from "vitest"
import { buildBreadcrumbs, navIconOf } from "./breadcrumbs"

describe("buildBreadcrumbs", () => {
  it("finds the icon of the menu entry, or of the one above it", () => {
    expect(navIconOf("/settings/notifications/staff")).toBe(Bell)
    expect(navIconOf("/collections/col_1")).toBe(Package)
    expect(navIconOf("/apps/unknown")).toBeUndefined()
  })

  it("shows the section label alone on a list page", () => {
    expect(buildBreadcrumbs("/products")).toEqual([{ label: "Products" }])
  })

  it("shows section / record title on a detail page", () => {
    expect(buildBreadcrumbs("/products/seed-1", "Seed product")).toEqual([
      { label: "Products", to: "/products" },
      { label: "Seed product" },
    ])
  })

  it("starts at the entry on a settings page", () => {
    expect(buildBreadcrumbs("/settings/stock")).toEqual([{ label: "Stock" }])
    expect(buildBreadcrumbs("/settings/menus/main", "main")).toEqual([
      { label: "Menus", to: "/settings/menus" },
      { label: "main" },
    ])
  })

  it("leads back through a page between a settings page and its record", () => {
    expect(buildBreadcrumbs("/settings/notifications/staff/low_stock_admin", "Low stock")).toEqual([
      { label: "Notifications", to: "/settings/notifications" },
      { label: "Staff notifications", to: "/settings/notifications/staff" },
      { label: "Low stock" },
    ])
  })

  it("names the record a page was opened from", () => {
    const parent = { label: "Color", to: "/settings/facets/color" }
    expect(buildBreadcrumbs("/settings/facets/color/values/red", "Red", parent)).toEqual([
      { label: "Filters", to: "/settings/facets" },
      parent,
      { label: "Red" },
    ])
    const type = { label: "Size chart", to: "/content/cty_1" }
    expect(buildBreadcrumbs("/content/cty_1/fld_1", "Small", type).slice(-2)).toEqual([
      type,
      { label: "Small" },
    ])
  })

  it("falls back to the unknown route param when no title is set", () => {
    expect(buildBreadcrumbs("/orders/ord_missing")).toEqual([
      { label: "Orders", to: "/orders" },
      { label: "ord_missing" },
    ])
  })

  it("keeps the parent section for a child list page", () => {
    expect(buildBreadcrumbs("/collections")).toEqual([
      { label: "Products", to: "/products" },
      { label: "Collections" },
    ])
  })

  it("labels the customer groups route instead of its raw segment", () => {
    expect(buildBreadcrumbs("/customers/groups")).toEqual([
      { label: "Customers", to: "/customers" },
      { label: "Customer groups" },
    ])
  })
})
