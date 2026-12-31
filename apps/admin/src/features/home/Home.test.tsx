import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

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
  await waitFor(() => expect(router.state.location.pathname).toBe("/s/ags_1"))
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

it("sends a common wish to a new chat", async () => {
  const api = mockApi({
    "admin.me": me(["agent:use", "reports:read"]),
    "admin.agent.status": () => ({ configured: true, models: ["m"], defaultModel: "m" }),
    "admin.agent.sessions.create": () => ({ id: "ags_1" }),
    "admin.agent.sessions.list": () => ({ items: [] }),
    "admin.agent.send": () => ({ ok: true }),
  })
  renderApp("/home")

  await userEvent.click(await screen.findByRole("button", { name: "Sales report" }))
  await waitFor(() =>
    expect(api.callsTo("admin.agent.send")[0]?.input).toMatchObject({
      sessionId: "ags_1",
      text: expect.stringContaining("last 30 days"),
    }),
  )
  // needs a right this admin does not have
  expect(screen.queryByRole("button", { name: "Add a product" })).not.toBeInTheDocument()
})
