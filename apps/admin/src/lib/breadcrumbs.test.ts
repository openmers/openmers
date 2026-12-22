import { describe, expect, it } from "vitest"
import { buildBreadcrumbs } from "./breadcrumbs"

describe("buildBreadcrumbs", () => {
  it("shows the section label alone on a list page", () => {
    expect(buildBreadcrumbs("/products")).toEqual([{ label: "Products" }])
  })

  it("shows section / record title on a detail page", () => {
    expect(buildBreadcrumbs("/products/seed-1", "Seed product")).toEqual([
      { label: "Products", to: "/products" },
      { label: "Seed product" },
    ])
  })

  it("shows Settings / item label on a settings page", () => {
    expect(buildBreadcrumbs("/settings/stock")).toEqual([
      { label: "Settings", to: "/settings/store" },
      { label: "Stock" },
    ])
    expect(buildBreadcrumbs("/settings/menus/main", "main")).toEqual([
      { label: "Settings", to: "/settings/store" },
      { label: "Menus", to: "/settings/menus" },
      { label: "main" },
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
