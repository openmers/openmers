import { screen, waitFor, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

it.each([
  ["/stock/transfers", "Transfers"],
  ["/stock", "Stock"],
  ["/stock/count", "Stock"],
  ["/orders/drafts", "Draft orders"],
  ["/blog/comments", "Comments"],
])("lights up one menu entry on %s", async (path, label) => {
  mockApi({ "admin.me": me(["products:read", "stock:read", "orders:read", "pages:read"]) })
  renderApp(`${path}?embedded=1`)

  const nav = await screen.findByRole("navigation", { name: "Main" })
  await waitFor(() => {
    const current = within(nav)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page")
    expect(current.map((link) => link.textContent)).toEqual([label])
  })
})
