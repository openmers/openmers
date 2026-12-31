import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { closeSideChat } from "./sideChatState"

afterEach(() => {
  closeSideChat()
  vi.unstubAllGlobals()
})

const answers = {
  "admin.me": me(["agent:use", "orders:read"]),
  "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
  "admin.agent.sessions.list": () => ({ items: [] }),
  "admin.agent.sessions.create": () => ({ id: "ags_1" }),
  "admin.agent.sessions.get": () => ({
    session: { id: "ags_1", title: "", status: "idle", model: "m", createdAt: 1, updatedAt: 1 },
    messages: [{ seq: 1, role: "user", text: "Which wait?", reasoning: null }],
    toolCalls: [],
  }),
  "admin.agent.send": () => ({ ok: true }),
  "admin.orders.list": () => ({ items: [], nextCursor: null }),
}

it("asks the assistant about the open page, then gives way to the chat", async () => {
  const user = userEvent.setup()
  const api = mockApi(answers)
  renderApp("/orders")
  const bar = await screen.findByRole("form", { name: "Work with the assistant" })
  await user.type(within(bar).getByLabelText("Message"), "Which wait?{Enter}")
  await waitFor(() =>
    expect(api.callsTo("admin.agent.send")[0]?.input).toMatchObject({
      sessionId: "ags_1",
      text: "Which wait?",
      page: { path: "/orders" },
    }),
  )
  const chat = await screen.findByRole("complementary", { name: "Chat" })
  await within(chat).findByText("Which wait?")
  await waitFor(() => expect(bar).not.toBeInTheDocument())
})

it("writes what is said after what was typed", async () => {
  let heard: { onresult: (event: unknown) => void } | undefined
  vi.stubGlobal(
    "SpeechRecognition",
    class {
      onresult = () => {}
      start() {
        heard = this
      }
      stop() {}
      abort() {}
    },
  )
  const user = userEvent.setup()
  mockApi(answers)
  renderApp("/orders")
  const box = within(
    await screen.findByRole("form", { name: "Work with the assistant" }),
  ).getByLabelText("Message")
  await user.type(box, "Show")
  await user.click(screen.getByRole("button", { name: "Dictate" }))
  act(() => heard?.onresult({ results: [[{ transcript: "late " }], [{ transcript: "orders" }]] }))
  expect(box).toHaveValue("Show late orders")
})
