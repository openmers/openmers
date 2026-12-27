import { screen, waitFor } from "@testing-library/react"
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
  totalGross: 12_000,
  hasPersonalization: false,
  placedAt: 1_700_000_000_000,
  subtotalNet: 10_000,
  taxTotal: 2_000,
  discountTotal: 0,
  shippingTotal: 0,
  paymentFee: 0,
  tip: 0,
  stockException: false,
  lines: [
    {
      id: "line_1",
      name: "Sneaker",
      sku: "SNK-1",
      quantity: 2,
      returnableQuantity: 2,
      shippableQuantity: 0,
      unitPriceNet: 5_000,
      unitPriceGross: 6_000,
      personalization: null,
      labels: {},
    },
  ],
  payments: [],
  fulfillments: [],
}

const summary = {
  id: "ret_1",
  orderId: "ord_1",
  state: "requested",
  kind: "withdrawal",
  createdAt: 1_700_000_000_000,
  noticeAt: null,
  rejectionReason: null,
}

const view = {
  ...summary,
  reason: "Too small",
  noticeChannel: "form",
  returnCode: "R-1",
  shipmentStatus: "shipped",
  shipmentCarrier: "UPS",
  trackingNumber: "TRK-1",
  lines: [{ orderLineId: "line_1", quantity: 1, restockable: true }],
}

it("starts a replacement and then leads to it", async () => {
  let exchange: { draft: string; number: string; order: string | null } | null = null
  const api = mockApi({
    "admin.me": me(["orders:read", "orders:write"]),
    "admin.orders.get": () => ({ order }),
    "admin.fulfillments.list": () => ({ items: [] }),
    "admin.returns.list": () => ({
      items: [{ ...summary, state: "approved" }],
      nextCursor: null,
    }),
    "admin.returns.get": () => ({
      return: { ...view, state: "approved", exchange },
      manualRefund: null,
    }),
    "admin.returns.exchange": () => {
      exchange = { draft: "drf_1", number: "D-1", order: null }
      return { ok: true, draft: "drf_1" }
    },
  })
  const { unmount } = renderApp("/orders/ord_1?embedded=1")
  await userEvent.click(
    await screen.findByRole("button", { name: "Send a replacement instead of a refund" }),
  )
  await waitFor(() => expect(api.callsTo("admin.returns.exchange")).toHaveLength(1))
  unmount()
  renderApp("/orders/ord_1?embedded=1")
  expect(await screen.findByRole("link", { name: "finish draft D-1" })).toBeInTheDocument()
})
