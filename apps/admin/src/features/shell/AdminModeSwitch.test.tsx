import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ADMIN_MODE_STORAGE_KEY, getAdminMode } from "../../lib/adminMode"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { closeSideChat } from "../builder/sideChatState"

beforeEach(() => localStorage.clear())
afterEach(() => {
  closeSideChat()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe("AdminModeSwitch", () => {
  it("opens the chat beside the plain admin, in full size and back, remembering the choice", async () => {
    mockApi({
      "admin.me": me(["agent:use"]),
      "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
      "admin.agent.sessions.list": () => ({ items: [] }),
    })
    const user = userEvent.setup()
    const { router } = renderApp("/")

    await waitFor(() => expect(router.state.location.pathname).toBe("/home"))
    expect(getAdminMode()).toBe("plain")

    await user.click(await screen.findByRole("button", { name: "Open the assistant" }))
    const chat = await screen.findByRole("complementary", { name: "Chat" })
    expect(within(chat).getByText("Where should we begin?")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Open the assistant" })).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe("/home")

    await user.click(within(chat).getByRole("button", { name: "Open in full size" }))
    await screen.findByRole("tab", { name: "Store" })
    await waitFor(() => expect(router.state.location.pathname).toBe("/"))
    expect(localStorage.getItem(ADMIN_MODE_STORAGE_KEY)).toBe("agent")

    await user.click(await screen.findByRole("button", { name: "Admin" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"))
    expect(localStorage.getItem(ADMIN_MODE_STORAGE_KEY)).toBe("plain")

    await user.click(await screen.findByRole("button", { name: "Close the chat" }))
    expect(await screen.findByRole("button", { name: "Open the assistant" })).toBeInTheDocument()
  })

  it("offers no chat to an admin who may not use the agent", async () => {
    mockApi({ "admin.me": me(["orders:read"]) })
    renderApp("/home")

    await screen.findByRole("navigation", { name: "Main" })
    expect(screen.queryByRole("button", { name: "Open the assistant" })).not.toBeInTheDocument()
  })

  it("renders the switch only outside the embedded frame", async () => {
    mockApi({ "admin.me": me([]) })
    renderApp("/home?embedded=1")

    await screen.findByRole("navigation", { name: "Main" })
    expect(screen.queryByRole("button", { name: "Open the assistant" })).not.toBeInTheDocument()
  })

  it("opens the agent shell on / when that mode was remembered", async () => {
    localStorage.setItem(ADMIN_MODE_STORAGE_KEY, "agent")
    mockApi({ "admin.me": me([]) })
    const { router } = renderApp("/")

    await screen.findByRole("tab", { name: "Store" })
    expect(router.state.location.pathname).toBe("/")
  })
})
