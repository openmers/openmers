import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

vi.mock("../../components/RichTextEditor", () => ({ RichTextEditor: () => null }))
afterEach(() => vi.unstubAllGlobals())

const none = { sent: 0, clicks: 0, orders: 0, sales: [] }
const message = {
  id: "aum_1",
  channel: "email",
  active: true,
  waitHours: 1440,
  orderNumber: null,
  unlessOrdered: true,
  subject: "We have missed you",
  previewText: "",
  blocks: [
    { type: "text", html: "<p>Hi</p>" },
    { type: "button", label: "Go", url: "/" },
  ],
  figures: { sent: 10, clicks: 2, orders: 1, sales: [{ currency: "USD", amount: 2500 }] },
}
const winBack = {
  id: "aut_1",
  name: "Win back",
  trigger: "order_placed",
  group: null,
  enabled: false,
  messages: [message],
  figures: message.figures,
  createdAt: 1,
  updatedAt: 1,
}
const template = {
  key: "thanks",
  category: "purchase",
  name: "Thank customers",
  about: "A thank-you",
  trigger: "order_placed",
  messages: [{ ...message, subject: "Thank you" }],
}

function api(more: Parameters<typeof mockApi>[0] = {}) {
  let item = winBack
  return mockApi({
    "admin.me": me(["customers:read", "customers:write"]),
    "admin.automations.list": () => ({ items: [item] }),
    "admin.automations.get": () => item,
    "admin.messageTemplates.list": () => ({ items: [] }),
    "admin.messageTemplates.render": () => ({ html: "<p>mail</p>" }),
    "admin.automations.update": (input) => {
      item = { ...item, ...(input as object) }
      return item
    },
    ...more,
  })
}

it("shows what each automation brought, and turns one on", async () => {
  const calls = api()
  const user = userEvent.setup()
  renderApp("/automations?embedded=1")
  expect(await screen.findAllByText("$25.00")).toHaveLength(2)
  await user.click(await screen.findByRole("link", { name: "Win back" }))
  expect(await screen.findByText(/60 days after the order/)).toHaveTextContent(
    "if they have not ordered since",
  )
  await user.click(screen.getByRole("button", { name: "Turn on" }))
  expect(await screen.findByRole("button", { name: "Turn off" })).toBeInTheDocument()
  expect(calls.callsTo("admin.automations.update")[0]?.input).toEqual({
    id: "aut_1",
    enabled: true,
  })
})

it("says why an automation cannot be turned on", async () => {
  api({
    "admin.automations.update": () => {
      throw new ApiFail("INVALID_STATE", 409, "Message 1: choose the discount code")
    },
  })
  const user = userEvent.setup()
  renderApp("/automations/aut_1?embedded=1")
  await user.click(await screen.findByRole("button", { name: "Turn on" }))
  await waitFor(() => expect(screen.getByText(/choose the discount code/)).toBeInTheDocument())
})

it("changes the wait and the parts of a message", async () => {
  const calls = api()
  const user = userEvent.setup()
  renderApp("/automations/aut_1/aum_1?embedded=1")
  fireEvent.change(await screen.findByLabelText("Wait"), { target: { value: "30" } })
  await user.click(screen.getByRole("button", { name: "Move Button up" }))
  await user.click(screen.getByRole("button", { name: "Add part" }))
  await user.click(await screen.findByRole("menuitem", { name: "Cart contents" }))
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(calls.callsTo("admin.automations.update")).toHaveLength(1))
  const { messages } = calls.callsTo("admin.automations.update")[0]!.input as {
    messages: { waitHours: number; blocks: { type: string }[] }[]
  }
  expect(messages[0]?.waitHours).toBe(720)
  expect(messages[0]?.blocks.map(({ type }) => type)).toEqual(["button", "text", "cart"])
})

it("starts from a ready automation after showing it", async () => {
  const calls = api({
    "admin.automations.templates": () => ({ items: [template] }),
    "admin.automations.create": () => ({ ...winBack, figures: none }),
  })
  const user = userEvent.setup()
  renderApp("/automations/new?embedded=1")
  await user.click(await screen.findByRole("link", { name: /Thank customers/ }))
  await user.click(await screen.findByRole("button", { name: "Use this one" }))
  expect(await screen.findByRole("heading", { name: "Win back" })).toBeInTheDocument()
  expect(calls.callsTo("admin.automations.create")[0]?.input).toEqual({
    template: "thanks",
    name: "Thank customers",
  })
})
