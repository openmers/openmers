import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { showAdminScreen } from "./adminScreen"
import { noteAgentChange } from "./agentChanges"
import { closeSideChat, openSideChat } from "./sideChatState"

afterEach(() => {
  closeSideChat()
  vi.unstubAllGlobals()
})

const session = (id: string, title: string) => ({
  id,
  title,
  status: "idle",
  model: "m",
  createdAt: 1,
  updatedAt: 1,
})

it("knows the open page, switches chats and follows what the agent does", async () => {
  const user = userEvent.setup()
  const api = mockApi({
    "admin.me": me(["agent:use", "orders:read"]),
    "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
    "admin.agent.sessions.list": () => ({
      items: [session("ags_1", "Mugs"), session("ags_2", "Tax")],
    }),
    "admin.agent.sessions.get": (input) => ({
      session: session((input as { id: string }).id, "x"),
      messages: [
        { seq: 1, role: "user", text: `In ${(input as { id: string }).id}`, reasoning: null },
      ],
      toolCalls: [],
    }),
    "admin.agent.send": () => ({ ok: true }),
    "admin.orders.list": () => ({ items: [], nextCursor: null }),
  })
  openSideChat("ags_1")
  const { router } = renderApp("/orders")

  const chat = await screen.findByRole("complementary", { name: "Chat" })
  await within(chat).findByText("In ags_1")
  await user.click(within(chat).getByRole("button", { name: "Chats" }))
  await user.click(await screen.findByRole("menuitem", { name: "Tax" }))
  await within(chat).findByText("In ags_2")

  await user.type(within(chat).getByLabelText("Message"), "Why?{Enter}")
  await waitFor(() =>
    expect(api.callsTo("admin.agent.send")[0]?.input).toMatchObject({
      sessionId: "ags_2",
      page: { path: "/orders" },
    }),
  )

  const reads = api.callsTo("admin.orders.list").length
  act(() => noteAgentChange())
  await waitFor(() => expect(api.callsTo("admin.orders.list").length).toBeGreaterThan(reads))

  act(() => showAdminScreen("/settings/apps/drafts/sad_1"))
  await waitFor(() => expect(router.state.location.pathname).toBe("/settings/apps/drafts/sad_1"))
  expect(screen.getByRole("complementary", { name: "Chat" })).toBeInTheDocument()
})
