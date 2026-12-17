import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ADMIN_MODE_STORAGE_KEY, getAdminMode } from "../../lib/adminMode"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

beforeEach(() => localStorage.clear())
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe("AdminModeSwitch", () => {
  it("defaults to the plain admin and toggles to the agent shell, remembering the choice", async () => {
    mockApi({ "admin.me": me([]) })
    const user = userEvent.setup()
    const { router } = renderApp("/")

    await waitFor(() => expect(router.state.location.pathname).toBe("/home"))
    expect(getAdminMode()).toBe("plain")

    await user.click(await screen.findByRole("button", { name: "Agent" }))
    await screen.findByRole("tab", { name: "Store" })
    await waitFor(() => expect(router.state.location.pathname).toBe("/"))
    expect(localStorage.getItem(ADMIN_MODE_STORAGE_KEY)).toBe("agent")

    await user.click(await screen.findByRole("button", { name: "Admin" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"))
    expect(localStorage.getItem(ADMIN_MODE_STORAGE_KEY)).toBe("plain")
  })

  it("renders the switch only outside the embedded frame", async () => {
    mockApi({ "admin.me": me([]) })
    renderApp("/home?embedded=1")

    await screen.findByRole("navigation", { name: "Main" })
    expect(screen.queryByRole("button", { name: "Agent" })).not.toBeInTheDocument()
  })

  it("opens the agent shell on / when that mode was remembered", async () => {
    localStorage.setItem(ADMIN_MODE_STORAGE_KEY, "agent")
    mockApi({ "admin.me": me([]) })
    const { router } = renderApp("/")

    await screen.findByRole("tab", { name: "Store" })
    expect(router.state.location.pathname).toBe("/")
  })
})
