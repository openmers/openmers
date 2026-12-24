import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { createQueryClient } from "../../router"
import { me, mockApi } from "../../test/http"
import { OrderHistory } from "./OrderHistory"

afterEach(() => vi.unstubAllGlobals())

const entry = (id: string, kind: string, rest: object = {}) => ({
  id,
  at: 1_700_000_000_000,
  kind,
  by: null,
  amount: null,
  text: null,
  ...rest,
})

it("tells who did what, and shows older entries on request", async () => {
  mockApi({
    "admin.orders.history": () => ({
      items: [
        entry("a", "held", { text: "Check the address", by: { type: "admin", name: "Ada" } }),
        entry("b", "payment_received", { amount: 1250 }),
        entry("c", "return_requested", { by: { type: "customer", name: null } }),
        ...Array.from({ length: 6 }, (_, i) => entry(`t${i}`, "tag_added", { text: `tag ${i}` })),
      ],
    }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrderHistory orderId="ord_1" currency="USD" />
    </QueryClientProvider>,
  )
  expect(await screen.findByText("Shipping put on hold")).toBeInTheDocument()
  expect(screen.getByText("Check the address")).toBeInTheDocument()
  expect(screen.getByText(/· Ada$/)).toBeInTheDocument()
  expect(screen.getByText("Payment received: $12.50")).toBeInTheDocument()
  expect(screen.getByText(/· Customer$/)).toBeInTheDocument()
  expect(screen.queryByText("tag 5")).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole("button", { name: "Show all (9)" }))
  expect(screen.getByText("tag 5")).toBeInTheDocument()
})

it("lists the mails to the customer and sends one again", async () => {
  const message = {
    id: "evt_1",
    type: "order_placed",
    channel: "email",
    recipient: "a***@example.com",
  }
  const api = mockApi({
    "admin.me": me(["orders:read", "orders:write"]),
    "admin.orders.history": () => ({
      items: [
        entry("m1", "message_sent", { message: { ...message, canResend: true } }),
        entry("m2", "message_failed", {
          message: { ...message, id: "evt_2", type: "refund_settled", canResend: false },
        }),
      ],
    }),
    "admin.orders.resendMessage": () => ({ ok: true }),
  })
  render(
    <QueryClientProvider client={createQueryClient()}>
      <OrderHistory orderId="ord_1" currency="USD" />
    </QueryClientProvider>,
  )
  expect(await screen.findByText("E-mail sent")).toBeInTheDocument()
  expect(screen.getByText("E-mail could not be delivered")).toBeInTheDocument()
  expect(screen.getByText("Order placed · a***@example.com")).toBeInTheDocument()
  await userEvent.click(await screen.findByRole("button", { name: "Send again" }))
  expect(api.callsTo("admin.orders.resendMessage")).toHaveLength(1)
  // What was just done is an entry of its own.
  await waitFor(() => expect(api.callsTo("admin.orders.history")).toHaveLength(2))
})
