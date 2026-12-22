import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { permissionLabel } from "./permissionLabels"

afterEach(() => vi.unstubAllGlobals())

it("fills the form from a preset, keeping only permissions this shop has", async () => {
  mockApi({
    "admin.me": me(["roles:read", "roles:write"]),
    "admin.roles.permissions": () => ["orders:read", "orders:write", "secrets:write"],
  })
  const user = userEvent.setup()
  renderApp("/settings/roles/new?embedded=1")

  await user.click(await screen.findByRole("combobox", { name: "Start from" }))
  await user.click(await screen.findByRole("option", { name: "Order staff" }))

  expect(screen.getByLabelText("Name")).toHaveValue("Order staff")
  expect(screen.getByLabelText("Code")).toHaveValue("order-staff")
  expect(screen.getByRole("checkbox", { name: "Orders: Edit" })).toBeChecked()
  expect(
    screen.getByRole("checkbox", { name: "Service keys and passwords: Edit" }),
  ).not.toBeChecked()
})

it("words an app's own permission code", () => {
  expect(permissionLabel("loyaltyPoints:grant_bonus")).toBe("Grant bonus")
})
