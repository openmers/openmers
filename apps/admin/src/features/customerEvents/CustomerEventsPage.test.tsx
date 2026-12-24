import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

it("adds a pixel with its tag and saves the list", async () => {
  const api = mockApi({
    "admin.me": me(["settings:read", "settings:write"]),
    "admin.customerEvents.get": () => ({ askConsent: true, pixels: [] }),
    "admin.customerEvents.update": (input) => input,
  })
  const user = userEvent.setup()
  renderApp("/settings/customer-events?embedded=1")
  await user.click(await screen.findByRole("link", { name: "Add Google tag" }))
  await user.type(await screen.findByLabelText("Google tag ID"), "G-ABC12345")
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(api.callsTo("admin.customerEvents.update")[0]?.input).toEqual({
      askConsent: true,
      pixels: [
        {
          id: expect.any(String),
          kind: "google",
          name: "Google tag",
          tag: "G-ABC12345",
          purpose: "analytics",
          enabled: true,
        },
      ],
    }),
  )
})

const pixel = {
  id: "px_1",
  kind: "meta",
  name: "Ads",
  tag: "1234567890",
  purpose: "marketing",
  enabled: true,
}

it("turns a pixel off from its row and removes it in its dialog", async () => {
  let events: Record<string, unknown> = { askConsent: true, pixels: [pixel] }
  const api = mockApi({
    "admin.me": me(["settings:read", "settings:write"]),
    "admin.customerEvents.get": () => events,
    "admin.customerEvents.update": (input) => {
      events = input as Record<string, unknown>
      return events
    },
  })
  const user = userEvent.setup()
  renderApp("/settings/customer-events?embedded=1")
  const toggle = await screen.findByRole("switch", { name: "Enable Ads" })
  await user.click(toggle)
  await waitFor(() =>
    expect(api.callsTo("admin.customerEvents.update")[0]?.input).toEqual({
      askConsent: true,
      pixels: [{ ...pixel, enabled: false }],
    }),
  )
  await waitFor(() => expect(toggle).toBeEnabled())
  await user.click(screen.getByRole("link", { name: "Ads" }))
  await user.click(await screen.findByRole("button", { name: "Remove" }))
  expect(await screen.findByText("No pixels yet.")).toBeInTheDocument()
})
