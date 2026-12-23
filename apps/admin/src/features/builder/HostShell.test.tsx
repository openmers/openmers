import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ADMIN_MODE_STORAGE_KEY } from "../../lib/adminMode"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { showAdminScreen } from "./adminScreen"
import { noteAgentChange } from "./agentChanges"

beforeEach(() => localStorage.setItem(ADMIN_MODE_STORAGE_KEY, "agent"))
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

const adminFrame = () => screen.getByTitle("Admin screen") as HTMLIFrameElement

describe("chat host", () => {
  it("renders the Store, Admin and Code tabs", async () => {
    mockApi({ "admin.me": me([]) })
    renderApp("/")

    const tabs = await screen.findByRole("tablist", { name: "Workspace" })
    expect(
      within(tabs)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Store", "Admin", "Code"])
    expect(screen.getByTitle("Store preview")).toBeInTheDocument()
  })

  it("asks the embedded admin to refetch after an agent change", async () => {
    mockApi({ "admin.me": me([]) })
    renderApp("/s/ses_1?tab=admin")

    await screen.findByRole("tab", { name: "Admin", selected: true })
    const target = adminFrame().contentWindow as Window
    const post = vi.spyOn(target, "postMessage")
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "ready" },
          origin: window.location.origin,
          source: target,
        }),
      )
    })
    act(() => noteAgentChange())
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        { type: "dataChanged", keys: [[]] },
        window.location.origin,
      ),
    )
    // the steps that follow at once share one later refetch
    act(() => noteAgentChange())
    act(() => noteAgentChange())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(post).toHaveBeenCalledTimes(1)
  })

  it("forwards Ctrl+K outside the iframe, switching to the Admin tab first", async () => {
    mockApi({ "admin.me": me([]) })
    const { router } = renderApp("/")
    await screen.findByRole("tab", { name: "Store", selected: true })
    const target = adminFrame().contentWindow as Window
    const post = vi.spyOn(target, "postMessage")
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "ready" },
          origin: window.location.origin,
          source: target,
        }),
      )
    })
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }))
    })
    await screen.findByRole("tab", { name: "Admin", selected: true })
    expect(router.state.location.search).toMatchObject({ tab: "admin" })
    expect(post).toHaveBeenCalledWith({ type: "openSearch" }, window.location.origin)
  })

  it("loads admin screens embedded and follows the frame's reported route", async () => {
    mockApi({ "admin.me": me([]) })
    renderApp("/s/ses_1?tab=admin")

    await screen.findByRole("tab", { name: "Admin", selected: true })
    expect(adminFrame().getAttribute("src")).toBe("/home?embedded=1")

    const data = { type: "routeChanged", path: "/orders" }
    const source = adminFrame().contentWindow as Window
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", { data, origin: window.location.origin, source }),
      )
    })
    expect(screen.getByLabelText("Admin address")).toHaveValue("/orders")
    const panel = screen.getByRole("tabpanel", { name: "Admin" })
    expect(within(panel).getByRole("link", { name: "Open in new tab" })).toHaveAttribute(
      "href",
      "/orders",
    )
  })

  it("shows the admin screen the chat asks for", async () => {
    mockApi({ "admin.me": me([]) })
    renderApp("/")
    await screen.findByRole("tab", { name: "Store", selected: true })
    act(() => showAdminScreen("/settings/apps/drafts/sad_1"))
    await screen.findByRole("tab", { name: "Admin", selected: true })
    expect(adminFrame().getAttribute("src")).toBe("/settings/apps/drafts/sad_1?embedded=1")
  })

  it("keeps the page reported by the embedded admin and sends it with chat messages", async () => {
    const user = userEvent.setup()
    const session = {
      id: "ags_1",
      title: "Stock",
      status: "idle",
      model: "m",
      createdAt: 1,
      updatedAt: 1,
    }
    const api = mockApi({
      "admin.me": me(["agent:use"]),
      "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
      "admin.agent.sessions.list": () => ({ items: [session] }),
      "admin.agent.sessions.get": () => ({ session, messages: [], toolCalls: [] }),
      "admin.agent.send": () => ({ ok: true }),
    })
    renderApp("/s/ags_1?tab=admin")

    await screen.findByRole("tab", { name: "Admin", selected: true })
    const source = adminFrame().contentWindow as Window
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "openmers:page", path: "/products/prod_1", title: "Product" },
          origin: window.location.origin,
          source,
        }),
      )
    })
    const message = await screen.findByLabelText("Message")
    await waitFor(() => expect(message).toBeEnabled())
    await user.click(message)
    await user.paste("Update this product")
    await user.click(screen.getByRole("button", { name: "Send" }))
    await waitFor(() => expect(api.callsTo("admin.agent.send")).toHaveLength(1))
    expect(api.callsTo("admin.agent.send")[0]?.input).toEqual({
      sessionId: "ags_1",
      text: "Update this product",
      model: "m",
      page: { path: "/products/prod_1", title: "Product" },
    })
  })

  it("renders a top-level admin route standalone", async () => {
    mockApi({ "admin.me": me(["orders:read"]) })
    const { router } = renderApp("/orders/ord_1")

    expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe("/orders/ord_1")
    expect(screen.queryByTitle("Admin screen")).not.toBeInTheDocument()
  })

  it("hides the outer bar in embedded mode and keeps the admin nav", async () => {
    mockApi({ "admin.me": me([]) })
    renderApp("/home?embedded=1")

    expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument()
    expect(screen.queryByRole("combobox", { name: "Channel" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "User menu" })).not.toBeInTheDocument()
  })

  it("shows the no-key notice and keeps sending disabled", async () => {
    mockApi({ "admin.me": me([]) })
    renderApp("/")

    expect(await screen.findByText("No LLM key configured")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Build" })).toBeDisabled()
    expect(screen.getByLabelText("Message")).toBeDisabled()
    await waitFor(() => expect(screen.getByRole("tab", { name: "Store" })).toBeEnabled())
  })
})
