import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

it("folds to icons, keeps the apps there and remembers it", async () => {
  mockApi({
    "admin.me": me(["orders:read", "channels:read", "apps:read"]),
    "admin.storeApps.menu": () => ({
      items: [
        { key: "texts", name: "Texts", icon: { glyph: "message", color: "blue" }, version: 1 },
      ],
    }),
  })
  renderApp("/home?embedded=1")

  const nav = await screen.findByRole("navigation", { name: "Main" })
  const app = await within(nav).findByRole("link", { name: /^Texts/ })
  expect(app.querySelector('[data-slot="app-icon"]')).toBeInTheDocument()
  expect(within(nav).getByRole("link", { name: /^All/ })).toHaveAttribute(
    "href",
    expect.stringContaining("/settings/apps"),
  )

  await userEvent.click(within(nav).getByRole("button", { name: "Collapse menu" }))
  expect(nav).toHaveClass("w-15")
  expect(within(nav).getByRole("link", { name: /^Texts/ })).toBeInTheDocument()
  expect(within(nav).getByRole("link", { name: "Orders" })).toBeInTheDocument()
  expect(localStorage.getItem("openmers-menu-folded")).toBe("1")

  await userEvent.click(within(nav).getByRole("button", { name: "Expand menu" }))
  expect(nav).toHaveClass("w-64")
  expect(localStorage.getItem("openmers-menu-folded")).toBeNull()
})
