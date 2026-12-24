import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const order = (n: number) => ({
  id: `ord_${n}`,
  number: `100${n}`,
  state: "placed",
  paymentStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  currency: "EUR",
  totalGross: 1000,
  stockException: false,
  placedAt: 0,
})

it("ships the ticked orders and keeps only the refused one for another try", async () => {
  let held = true
  const api = mockApi({
    "admin.me": me(["orders:read", "orders:write"]),
    "admin.orders.list": () => ({ items: [order(1), order(2)], nextCursor: null }),
    "admin.payments.pendingTransfers": () => ({ items: [] }),
    "admin.payments.methodMismatches": () => ({ items: [] }),
    "admin.fulfillments.shipOrder": (input) => {
      if (held && (input as { orderId: string }).orderId === "ord_1") {
        throw new ApiFail("CONFLICT", 409, "order is on hold")
      }
      return { shipped: 1 }
    },
  })
  const user = userEvent.setup()
  renderApp("/orders?embedded=1")
  await screen.findByRole("cell", { name: "1001" })
  for (const box of screen.getAllByRole("checkbox").slice(1)) await user.click(box)
  await user.click(screen.getByRole("button", { name: "Ship (2)" }))

  const dialog = within(await screen.findByRole("dialog"))
  await user.type(dialog.getByLabelText("Carrier"), "UPS")
  await user.type(dialog.getByLabelText("Tracking number of 1002"), "T2")
  await user.click(dialog.getByRole("button", { name: "Ship (2)" }))
  expect(await dialog.findByRole("alert")).toHaveTextContent("Order is on hold.")
  expect(dialog.getByText("Shipped")).toBeVisible()

  held = false
  await user.click(await dialog.findByRole("button", { name: "Ship (1)" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  expect(api.callsTo("admin.fulfillments.shipOrder").map((call) => call.input)).toEqual([
    { orderId: "ord_1", carrier: "UPS" },
    { orderId: "ord_2", carrier: "UPS", trackingNumber: "T2" },
    { orderId: "ord_1", carrier: "UPS" },
  ])
})
