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

  await userEvent.click(screen.getByRole("link", { name: "1+ order to ship" }))
  await waitFor(() =>
    expect(api.callsTo("admin.orders.list").at(-1)?.input).toEqual({ limit: 20, toShip: true }),
  )
  expect(await screen.findByRole("combobox", { name: "Status filter" })).toHaveTextContent(
    "To ship",
  )
})
