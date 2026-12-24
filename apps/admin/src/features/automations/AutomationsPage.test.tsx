import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

vi.mock("../../components/RichTextEditor", () => ({ RichTextEditor: () => null }))
afterEach(() => vi.unstubAllGlobals())

const winBack = {
  kind: "win_back",
  enabled: false,
  delayHours: 1440,
  subject: "We have missed you",
  body: "<p>Hi</p>",
  sentCount: 0,
}

it("lists every automatic e-mail and turns one on with a wait in days", async () => {
  let item = winBack
  const api = mockApi({
    "admin.me": me(["customers:read", "customers:write", "settings:read"]),
    "admin.automations.list": () => ({ items: [item] }),
    "admin.automations.update": (input) => {
      item = { ...item, ...(input as object) }
      return item
    },
    "admin.carts.reminder.get": () => ({ enabled: true, delayHours: 24 }),
    "admin.backInStock.settings.get": () => ({ enabled: false }),
  })
  const user = userEvent.setup()
  renderApp("/automations?embedded=1")
  expect(await screen.findByText("60 days after the last order")).toBeInTheDocument()
  expect(await screen.findByText("Remind of an abandoned cart")).toBeInTheDocument()
  expect(await screen.findByText("Say that a product is back")).toBeInTheDocument()

  await user.click(screen.getByRole("button", { name: "Edit Win customers back" }))
  await user.click(screen.getByRole("switch", { name: "Send this e-mail" }))
  fireEvent.change(screen.getByLabelText("Wait (days) after the last order"), {
    target: { value: "30" },
  })
  await user.click(screen.getByRole("button", { name: "Save" }))
  expect(await screen.findByText("30 days after the last order")).toBeInTheDocument()
  expect(api.callsTo("admin.automations.update")[0]?.input).toMatchObject({
    kind: "win_back",
    enabled: true,
    delayHours: 720,
  })
})

it("says why an automation cannot be turned on", async () => {
  mockApi({
    "admin.me": me(["customers:read", "customers:write"]),
    "admin.automations.list": () => ({ items: [winBack] }),
    "admin.automations.update": () => {
      throw new ApiFail("INVALID_STATE", 409, "Set up an e-mail service first")
    },
  })
  const user = userEvent.setup()
  renderApp("/automations?embedded=1")
  await user.click(await screen.findByRole("button", { name: "Edit Win customers back" }))
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(screen.getByText(/Set up an e-mail service first/)).toBeInTheDocument(),
  )
})
