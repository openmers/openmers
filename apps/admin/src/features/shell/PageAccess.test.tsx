import { screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

it("says the role does not include a screen instead of showing an empty list", async () => {
  mockApi({ "admin.me": me(["orders:read"]) })
  renderApp("/products?embedded=1")

  expect(await screen.findByText(/Your role does not include Products/)).toBeInTheDocument()
  expect(screen.queryByText("No products")).not.toBeInTheDocument()
})

it("opens the first settings screen the role includes", async () => {
  mockApi({ "admin.me": me(["roles:read"]), "admin.roles.list": () => [] })
  renderApp("/settings?embedded=1")

  expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument()
})
