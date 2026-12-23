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
  await user.click(await screen.findByRole("button", { name: "Add Google tag" }))
  await user.type(screen.getByLabelText("Google tag ID"), "G-ABC12345")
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
