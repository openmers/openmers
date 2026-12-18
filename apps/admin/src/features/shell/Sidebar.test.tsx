import { act, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

describe("Sidebar", () => {
  it("hides nav items the permission set lacks and keeps Settings out of the main list", async () => {
    mockApi({ "admin.me": me(["orders:read", "channels:read"]) })
    renderApp("/home?embedded=1")

    const nav = await screen.findByRole("navigation", { name: "Main" })
    expect(within(nav).getByRole("link", { name: "Home" })).toBeInTheDocument()
    expect(within(nav).getByRole("link", { name: "Orders" })).toBeInTheDocument()
    expect(within(nav).queryByRole("link", { name: "Products" })).not.toBeInTheDocument()
    expect(within(nav).queryByRole("link", { name: "Channels" })).not.toBeInTheDocument()
    expect(within(nav).getByRole("link", { name: "Settings" })).toBeInTheDocument()
    expect(screen.queryByRole("navigation", { name: "Settings" })).not.toBeInTheDocument()
  })

  it("hides the outbox entry when outbox:read is not held on all channels", async () => {
    mockApi({ "admin.me": me(["audit:read", "outbox:read"], []) })
    renderApp("/settings/audit?embedded=1")

    const panel = await screen.findByRole("navigation", { name: "Settings" })
    expect(within(panel).queryByRole("link", { name: "Outbox" })).not.toBeInTheDocument()
  })

  it("shows the outbox entry when outbox:read is held on all channels", async () => {
    mockApi({ "admin.me": me(["audit:read", "outbox:read"]) })
    renderApp("/settings/audit?embedded=1")

    const panel = await screen.findByRole("navigation", { name: "Settings" })
    expect(within(panel).getByRole("link", { name: "Outbox" })).toBeInTheDocument()
  })

  it("shows Companies only when customers:read is held on all channels", async () => {
    mockApi({ "admin.me": me(["customers:read"], []) })
    renderApp("/home?embedded=1")

    const nav = await screen.findByRole("navigation", { name: "Main" })
    expect(within(nav).getByRole("link", { name: "Customers" })).toBeInTheDocument()
    expect(within(nav).queryByRole("link", { name: "Companies" })).not.toBeInTheDocument()
  })

  it("shows Companies for an admin with global customers:read", async () => {
    mockApi({ "admin.me": me(["customers:read"]) })
    renderApp("/customers?embedded=1")

    const nav = await screen.findByRole("navigation", { name: "Main" })
    expect(within(nav).getByRole("link", { name: "Companies" })).toBeInTheDocument()
  })

  it("keeps submenu children collapsed on home", async () => {
    mockApi({ "admin.me": me(["products:read", "orders:read", "customers:read"]) })
    renderApp("/home?embedded=1")

    const nav = await screen.findByRole("navigation", { name: "Main" })
    expect(within(nav).getByRole("link", { name: "Products" })).toBeInTheDocument()
    expect(within(nav).queryByRole("link", { name: "Collections" })).not.toBeInTheDocument()
    expect(within(nav).queryByRole("link", { name: "Returns" })).not.toBeInTheDocument()
  })

  it("expands submenu children on the parent route", async () => {
    mockApi({ "admin.me": me(["products:read", "stock:read", "customers:read"]) })
    renderApp("/products?embedded=1")

    const nav = await screen.findByRole("navigation", { name: "Main" })
    expect(within(nav).getByRole("link", { name: "Products" })).toBeInTheDocument()
    expect(await within(nav).findByRole("link", { name: "Collections" })).toBeInTheDocument()
    expect(within(nav).getByRole("link", { name: "Stock" })).toBeInTheDocument()
    expect(within(nav).queryByRole("link", { name: "Returns" })).not.toBeInTheDocument()
  })

  it("expands submenu children on a child route and hides unpermitted ones", async () => {
    mockApi({ "admin.me": me(["products:read"]) })
    renderApp("/collections?embedded=1")

    const nav = await screen.findByRole("navigation", { name: "Main" })
    expect(await within(nav).findByRole("link", { name: "Collections" })).toBeInTheDocument()
    expect(within(nav).queryByRole("link", { name: "Stock" })).not.toBeInTheDocument()
  })

  it("opens the search dialog when the host sends openSearch", async () => {
    mockApi({ "admin.me": me(["products:read"]) })
    renderApp("/home?embedded=1")

    await screen.findByRole("navigation", { name: "Main" })
    expect(screen.queryByLabelText(/Search products/)).not.toBeInTheDocument()
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "openSearch" },
          origin: window.location.origin,
          source: window,
        }),
      )
    })
    expect(await screen.findByLabelText(/Search products/)).toBeInTheDocument()
  })

  it("collapses to a rail and opens the Settings panel on a Settings route", async () => {
    mockApi({ "admin.me": me(["orders:read", "channels:read", "audit:read"]) })
    renderApp("/settings/channels?embedded=1")

    const panel = await screen.findByRole("navigation", { name: "Settings" })
    expect(screen.getByRole("navigation", { name: "Main" })).toHaveClass("w-15")
    expect(within(panel).getByRole("link", { name: "Back to home" })).toBeInTheDocument()
    expect(within(panel).getByRole("link", { name: "Channels" })).toBeInTheDocument()
    expect(within(panel).getByRole("link", { name: "Audit log" })).toBeInTheDocument()
    expect(within(panel).queryByRole("link", { name: "Roles" })).not.toBeInTheDocument()

    fireEvent.change(within(panel).getByLabelText("Filter settings"), {
      target: { value: "aud" },
    })
    expect(within(panel).queryByRole("link", { name: "Channels" })).not.toBeInTheDocument()
    expect(within(panel).getByRole("link", { name: "Audit log" })).toBeInTheDocument()
    expect(within(panel).getByRole("heading", { name: "System" })).toBeInTheDocument()
    expect(within(panel).queryByRole("heading", { name: "Store" })).not.toBeInTheDocument()
    expect(within(panel).queryByRole("heading", { name: "More" })).not.toBeInTheDocument()
  })

  it("groups all settings entries under section headings with Theme in More", async () => {
    const all = [
      "settings:read",
      "channels:read",
      "audit:read",
      "outbox:read",
      "stock:read",
      "prices:read",
      "products:read",
      "pages:read",
      "agent:use",
      "roles:read",
      "admins:read",
      "apiKeys:read",
      "apps:read",
      "themes:read",
    ]
    mockApi({ "admin.me": me(all) })
    renderApp("/settings/store?embedded=1")

    const panel = await screen.findByRole("navigation", { name: "Settings" })
    for (const heading of ["Store", "Catalog", "Customers", "AI", "Access", "System", "More"]) {
      expect(within(panel).getByRole("heading", { name: heading })).toBeInTheDocument()
    }
    const labels = [
      "Store details",
      "Channels",
      "Markets",
      "Tax",
      "Shipping",
      "Payments",
      "Returns",
      "Checkout fields",
      "Stock",
      "Price lists",
      "Facets",
      "Menus",
      "Redirects",
      "Favourites",
      "Back in stock",
      "Abandoned cart reminder",
      "Notifications",
      "Memory",
      "AI usage",
      "Agent drafts",
      "Roles",
      "Admins",
      "API keys",
      "Apps",
      "Audit log",
      "Outbox",
      "System",
      "Theme",
    ]
    for (const label of labels) {
      expect(within(panel).getByRole("link", { name: label })).toBeInTheDocument()
    }
    const more = within(panel).getByRole("heading", { name: "More" }).closest("div")
    expect(more).not.toBeNull()
    expect(within(more as HTMLElement).getByRole("link", { name: "Theme" })).toBeInTheDocument()
  })

  it("hides empty sections when permissions leave only one group", async () => {
    mockApi({ "admin.me": me(["channels:read"]) })
    renderApp("/settings/channels?embedded=1")

    const panel = await screen.findByRole("navigation", { name: "Settings" })
    expect(within(panel).getByRole("heading", { name: "Store" })).toBeInTheDocument()
    expect(within(panel).getByRole("link", { name: "Channels" })).toBeInTheDocument()
    for (const heading of ["Catalog", "Customers", "AI", "Access", "System", "More"]) {
      expect(within(panel).queryByRole("heading", { name: heading })).not.toBeInTheDocument()
    }
  })

  it("keeps the Settings top block fixed while only the settings list scrolls", async () => {
    mockApi({ "admin.me": me(["channels:read", "audit:read"]) })
    renderApp("/settings/channels?embedded=1")

    const panel = await screen.findByRole("navigation", { name: "Settings" })
    const scroll = within(panel).getByTestId("settings-nav-scroll")
    expect(scroll).toHaveClass(
      "overflow-y-auto",
      "[scrollbar-width:thin]",
      "[scrollbar-color:var(--color-nav-active)_transparent]",
    )
    expect(scroll).toContainElement(within(panel).getByRole("link", { name: "Channels" }))
    expect(scroll).not.toContainElement(within(panel).getByLabelText("Filter settings"))
    expect(scroll).not.toContainElement(within(panel).getByRole("link", { name: "Back to home" }))
  })

  it("keeps the main sidebar brand and search fixed while the nav list scrolls", async () => {
    mockApi({ "admin.me": me(["orders:read", "channels:read"]) })
    renderApp("/home?embedded=1")

    const nav = await screen.findByRole("navigation", { name: "Main" })
    const scroll = within(nav).getByTestId("main-nav-scroll")
    expect(scroll).toHaveClass(
      "overflow-y-auto",
      "[scrollbar-width:thin]",
      "[scrollbar-color:var(--color-nav-active)_transparent]",
    )
    expect(scroll).toContainElement(within(nav).getByRole("link", { name: "Orders" }))
    expect(scroll).not.toContainElement(within(nav).getByRole("button", { name: "Search" }))
  })
})
