import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { closeSideChat } from "../builder/sideChatState"

afterEach(() => {
  closeSideChat()
  vi.unstubAllGlobals()
})

it("links the orders to ship to the filtered list and leaves out what does not wait", async () => {
  const order = {
    id: "ord_1",
    number: "1001",
    state: "placed",
    paymentStatus: "awaiting",
    fulfillmentStatus: "unfulfilled",
    currency: "EUR",
    totalGross: 1000,
    stockException: false,
    placedAt: 0,
  }
  const transfer = (id: string) => ({
    id,
    orderId: null,
    number: null,
    email: null,
    amount: 1000,
    currency: "EUR",
    created: 0,
    expires: 1,
  })
  const api = mockApi({
    "admin.me": me(["orders:read"]),
    "admin.orders.list": () => ({ items: [order], nextCursor: "c2" }),
    "admin.returns.list": () => ({ items: [], nextCursor: null }),
    "admin.payments.pendingTransfers": () => ({ items: [transfer("a"), transfer("b")] }),
    "admin.payments.methodMismatches": () => ({ items: [] }),
  })
  renderApp("/home?embedded=1")

  expect(await screen.findByRole("link", { name: "2 bank transfers to confirm" })).toBeVisible()
  expect(screen.queryByText(/to answer/)).not.toBeInTheDocument()

  await userEvent.click(screen.getByRole("link", { name: "1+ orders are waiting to be packed." }))
  await waitFor(() =>
    expect(api.callsTo("admin.orders.list").at(-1)?.input).toEqual({ limit: 20, toShip: true }),
  )
  expect(await screen.findByRole("combobox", { name: "Status filter" })).toHaveTextContent(
    "To ship",
  )
})

it("opens a chat with the question asked", async () => {
  const api = mockApi({
    "admin.me": me(["agent:use"]),
    "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
    "admin.agent.sessions.create": () => ({ id: "ags_1" }),
    "admin.agent.sessions.list": () => ({ items: [] }),
    "admin.agent.send": () => ({ ok: true }),
  })
  const { router } = renderApp("/home")
  const message = await screen.findByLabelText("Message")
  await waitFor(() => expect(message).toBeEnabled())
  await userEvent.type(message, "What sells best?{Enter}")
  // the chat opens beside the screen and its box takes over
  const chat = await screen.findByRole("complementary", { name: "Chat" })
  await waitFor(() => expect(screen.getAllByLabelText("Message")).toHaveLength(1))
  expect(chat).toContainElement(screen.getByLabelText("Message"))
  expect(router.state.location.pathname).toBe("/home")
  expect(api.callsTo("admin.agent.send")[0]?.input).toEqual({
    sessionId: "ags_1",
    text: "What sells best?",
  })
})

it("shows the numbers of the main currency and what runs out, until it is waved away", async () => {
  localStorage.clear()
  const totals = (gross: number, orderCount: number) => ({ gross, orderCount })
  mockApi({
    "admin.me": me(["reports:read", "settings:read"]),
    "admin.reports.overview": () => ({
      currencies: [
        { currency: "USD", current: totals(12400, 6), previous: totals(10000, 8), days: [] },
      ],
    }),
    "admin.reports.visits": () => ({
      current: { visitors: 200, ordered: 5 },
      previous: { visitors: 100, ordered: 5 },
      days: [],
    }),
    "admin.reports.live": () => ({ visitors: 9 }),
    "admin.reports.lowStock": () => ({
      threshold: 5,
      items: [{ variantPublicId: "var_1", productName: "Mug", variantName: "", available: 2 }],
    }),
    "admin.onboarding.goals": () => ({
      goals: [
        {
          key: "abroad",
          tasks: [
            { key: "language", done: true },
            { key: "market", done: false },
          ],
        },
        { key: "returning", tasks: [{ key: "group", done: true }] },
      ],
    }),
  })
  renderApp("/home")
  expect(
    await screen.findByRole("link", { name: /Total sales.*\$124\.00.*Up\s*24%/ }),
  ).toBeVisible()
  expect(await screen.findByRole("link", { name: /Conversion.*2\.5%.*Down\s*50%/ })).toBeVisible()
  expect(await screen.findByText("In the shop now: 9")).toBeVisible()
  // finished goals go away, the others lead to their next task
  expect(await screen.findByText("1 of 2 tasks completed")).toBeVisible()
  expect(screen.getByRole("link", { name: "Open another market" })).toBeVisible()
  expect(screen.queryByText("Bring customers back")).not.toBeInTheDocument()

  expect(await screen.findByRole("link", { name: "Restock Mug: 2 left." })).toBeVisible()
  await userEvent.click(screen.getByRole("button", { name: "Dismiss" }))
  expect(screen.queryByText("Restock Mug: 2 left.")).not.toBeInTheDocument()
})

it("puts a common wish into the box and sends it with the details", async () => {
  const api = mockApi({
    "admin.me": me(["agent:use", "reports:read"]),
    "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
    "admin.agent.sessions.create": () => ({ id: "ags_1" }),
    "admin.agent.sessions.list": () => ({ items: [] }),
    "admin.agent.send": () => ({ ok: true }),
  })
  renderApp("/home")

  const wish = await screen.findByRole("button", { name: "Sales report" })
  await waitFor(() => expect(wish).toBeEnabled())
  const send = screen.getByRole("button", { name: "Send" })
  expect(send).toBeDisabled()
  await userEvent.click(wish)
  expect(send).toBeEnabled()
  await userEvent.click(screen.getByRole("button", { name: "Remove Sales report" }))
  expect(send).toBeDisabled()

  await userEvent.click(wish)
  expect(api.callsTo("admin.agent.send")).toHaveLength(0)
  await userEvent.type(screen.getByLabelText("Message"), "Only mugs{Enter}")
  await waitFor(() =>
    expect(api.callsTo("admin.agent.send")[0]?.input).toMatchObject({
      sessionId: "ags_1",
      text: expect.stringMatching(/last 30 days.*\n\nOnly mugs$/s),
    }),
  )
  // needs a right this admin does not have
  expect(screen.queryByRole("button", { name: "Add a product" })).not.toBeInTheDocument()
})

it("opens an earlier chat or the empty side chat straight from the box", async () => {
  mockApi({
    "admin.me": me(["agent:use", "products:write", "promotions:write", "reports:read"]),
    "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
    "admin.agent.sessions.list": () => ({
      items: [
        { id: "ags_7", title: "Tax", status: "idle", model: "m", createdAt: 1, updatedAt: 1 },
      ],
    }),
    "admin.agent.sessions.get": () => ({
      session: {
        id: "ags_7",
        title: "Tax",
        status: "idle",
        model: "m",
        createdAt: 1,
        updatedAt: 1,
      },
      messages: [{ seq: 1, role: "user", text: "Which rate?", reasoning: null }],
      toolCalls: [],
    }),
  })
  renderApp("/home")

  // what does not fit in the row waits in its menu
  const more = await screen.findByRole("button", { name: "More" })
  await waitFor(() => expect(more).toBeEnabled())
  await userEvent.click(more)
  await userEvent.click(await screen.findByRole("menuitem", { name: "Collection" }))
  expect(screen.getByRole("button", { name: "Remove Collection" })).toBeVisible()

  await userEvent.click(screen.getByRole("button", { name: "Open the assistant" }))
  expect(await screen.findByRole("complementary", { name: "Chat" })).toBeVisible()
  act(() => closeSideChat())

  await userEvent.click(await screen.findByRole("button", { name: "Chats" }))
  await userEvent.click(await screen.findByRole("menuitem", { name: "Tax" }))
  expect(await screen.findByText("Which rate?")).toBeVisible()
})
