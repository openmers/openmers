import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const settings = {
  maxDays: 14,
  description: "Send it back within the window.",
  customerCanRequest: true,
  autoApprove: false,
  autoCompleteDelivered: true,
  rules: { restockingPercent: 0, shippingFee: 0, finalSaleTag: "" },
}

describe("Return settings", () => {
  it("saves the window and the auto-approve toggle", async () => {
    const api = mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.returns.settings.get": () => settings,
      "admin.returns.settings.update": (input) => ({
        ...settings,
        ...(input as Partial<typeof settings>),
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/returns?embedded=1")

    expect(await screen.findByRole("heading", { name: "Return settings" })).toBeInTheDocument()
    const days = screen.getByLabelText("Return window (days)")
    await user.clear(days)
    await user.type(days, "30")
    await user.click(screen.getByRole("switch", { name: "Auto-approve returns" }))
    await user.clear(screen.getByLabelText("Restocking fee (%)"))
    await user.type(screen.getByLabelText("Restocking fee (%)"), "15")
    await user.type(screen.getByLabelText("Final sale label"), "final-sale")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.returns.settings.update")[0]?.input).toEqual({
        maxDays: 30,
        description: "Send it back within the window.",
        customerCanRequest: true,
        autoApprove: true,
        autoCompleteDelivered: true,
        rules: { restockingPercent: 15, shippingFee: 0, finalSaleTag: "final-sale" },
      }),
    )
  })

  it("hides Save without settings:write", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.returns.settings.get": () => settings,
    })
    renderApp("/settings/returns?embedded=1")

    expect(await screen.findByLabelText("Return window (days)")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
  })
})

describe("Return settings description", () => {
  it("caps the description at 4000 characters and flags an overlong value", async () => {
    mockApi({
      "admin.me": me(["settings:read", "settings:write"]),
      "admin.returns.settings.get": () => settings,
    })
    const user = userEvent.setup()
    renderApp("/settings/returns?embedded=1")

    const description = await screen.findByLabelText("Description")
    expect(description).toHaveAttribute("maxLength", "4000")

    fireEvent.change(description, { target: { value: "x".repeat(4001) } })
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveAttribute("id", "return-description-error")
    expect(alert).toHaveTextContent("Description must be at most 4000 characters.")
    expect(description).toHaveAttribute("aria-invalid", "true")
    expect(description).toHaveAttribute("aria-describedby", "return-description-error")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  })
})
