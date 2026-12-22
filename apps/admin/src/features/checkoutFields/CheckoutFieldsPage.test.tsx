import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const defaults = {
  company: "optional",
  addressLine2: "optional",
  phone: "optional",
  district: "optional",
  state: "optional",
  postalCode: "optional",
  taxId: "optional",
}

describe("Checkout fields settings", () => {
  it("saves the selected mode for one field", async () => {
    const api = mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.checkout.fields.get": () => defaults,
      "admin.checkout.fields.update": (input) => ({ ...defaults, ...(input as object) }),
    })
    const user = userEvent.setup()
    renderApp("/settings/checkout-fields?embedded=1")

    expect(await screen.findByRole("heading", { name: "Checkout fields" })).toBeInTheDocument()
    await user.click(screen.getByRole("combobox", { name: "Company" }))
    await user.click(await screen.findByRole("option", { name: "Required" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.checkout.fields.update")[0]?.input).toEqual({
        ...defaults,
        company: "required",
      }),
    )
  })

  it("disables Save until a field changes and locks inputs while saving", async () => {
    mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.checkout.fields.get": () => defaults,
      "admin.checkout.fields.update": () => new Promise(() => {}),
    })
    const user = userEvent.setup()
    renderApp("/settings/checkout-fields?embedded=1")

    expect(await screen.findByLabelText("Company")).toBeInTheDocument()
    const save = screen.getByRole("button", { name: "Save" })
    expect(save).toBeDisabled()
    await user.click(screen.getByRole("combobox", { name: "Company" }))
    await user.click(await screen.findByRole("option", { name: "Required" }))
    expect(save).toBeEnabled()
    await user.click(save)
    await waitFor(() => expect(screen.getByLabelText("Company")).toBeDisabled())
  })

  it("hides Save without settings:write", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.checkout.fields.get": () => defaults,
    })
    renderApp("/settings/checkout-fields?embedded=1")

    expect(await screen.findByLabelText("Company")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
  })
})
