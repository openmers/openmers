import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const order = {
  id: "ord_1",
  number: "1001",
  state: "placed",
  paymentStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  currency: "USD",
  totalGross: 0,
  hasPersonalization: false,
  placedAt: 0,
  subtotalNet: 0,
  taxTotal: 0,
  discountTotal: 0,
  shippingTotal: 0,
  paymentFee: 0,
  tip: 0,
  stockException: false,
  lines: [],
  payments: [],
  buyer: {
    customerId: "cus_1",
    name: "Ada Stone",
    email: "ada@example.com",
    shippingAddress: {
      firstName: "Ada",
      addressLine1: "1 Main St",
      city: "Springfield",
      country: "US",
      taxId: "42",
    },
    billingAddress: null,
    shippingMethod: "Parcel",
    checkoutFields: [
      { app: "invoice", key: "idNo", label: "ID number", value: "11111111110" },
      { app: "invoice", key: "from", label: "Found by", value: "web", text: "Internet" },
    ],
  },
}

it("shows the buyer and saves a corrected address without losing hidden fields", async () => {
  const saved = vi.fn(() => ({ ok: true }))
  mockApi({
    "admin.me": me(["orders:read", "orders:write", "customers:read"]),
    "admin.orders.get": () => ({ order }),
    "admin.orders.setShippingAddress": saved,
  })
  renderApp("/orders/ord_1")
  const user = userEvent.setup()

  expect(await screen.findByRole("link", { name: "Ada Stone" })).toBeInTheDocument()
  expect(screen.getByText("Shipping method: Parcel")).toBeInTheDocument()
  expect(screen.getByText("11111111110")).toBeInTheDocument()
  expect(screen.getByText("Internet")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: "Edit address" }))
  const dialog = await screen.findByRole("dialog")
  const line = within(dialog).getByLabelText("Address")
  await user.clear(line)
  await user.type(line, "2 Oak Ave")
  await user.click(within(dialog).getByRole("button", { name: "Save address" }))

  await waitFor(() => expect(saved).toHaveBeenCalled())
  expect(JSON.stringify(saved.mock.calls)).toContain("2 Oak Ave")
  expect(JSON.stringify(saved.mock.calls)).toContain('"taxId":"42"')
})
