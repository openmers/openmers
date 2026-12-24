import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { mockApi } from "../../test/http"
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
