import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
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
      returnableQuantity: 0,
      shippableQuantity: 1,
      unitPriceNet: 5_000,
      unitPriceGross: 6_000,
      personalization: null,
      labels: {},
    },
  ],
  payments: [],
  fulfillments: [],
}

const shipment = {
  id: "ful_1",
  state: "pending",
  kind: "physical",
  carrier: "DHL",
  trackingNumber: "T-1",
  trackingUrlTemplate: null,
  deliveredAt: null,
  createdAt: 1_700_000_000_000,
  lines: [{ orderLineId: "line_1", quantity: 1 }],
}

function handlers(create?: () => unknown) {
  return {
    "admin.me": me(["orders:read", "orders:write"]),
    "admin.orders.get": () => ({ order }),
    "admin.fulfillments.list": () => ({ items: [shipment] }),
    "admin.fulfillments.create": create ?? (() => ({ id: "ful_2" })),
  }
}

describe("FulfillmentPanel", () => {
  it("lists shipments and marks one shipped", async () => {
    const api = mockApi({
      ...handlers(),
      "admin.fulfillments.markShipped": () => ({ ok: true }),
    })
    renderApp("/orders/ord_1?embedded=1")

    expect(await screen.findByRole("heading", { name: "Shipments" })).toBeInTheDocument()
    expect(screen.getByText("DHL")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Mark shipped" }))
    await waitFor(() => expect(api.callsTo("admin.fulfillments.markShipped")).toHaveLength(1))
  })

  it("corrects the tracking of a parcel on its way", async () => {
    const api = mockApi({
      ...handlers(),
      "admin.fulfillments.list": () => ({ items: [{ ...shipment, state: "shipped" }] }),
      "admin.fulfillments.updateTracking": () => ({ ok: true }),
    })
    renderApp("/orders/ord_1?embedded=1")
    await userEvent.click(await screen.findByRole("button", { name: "Edit tracking" }))
    const number = await screen.findByLabelText("Tracking number")
    await userEvent.clear(number)
    await userEvent.type(number, "T-2")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.fulfillments.updateTracking")[0]?.input).toEqual({
        id: "ful_1",
        carrier: "DHL",
        trackingNumber: "T-2",
      }),
    )
  })

  it("speaks of pickup when the customer collects the order", async () => {
    mockApi({
      ...handlers(),
      "admin.orders.get": () => ({ order: { ...order, pickup: "Main Street" } }),
      "admin.fulfillments.list": () => ({ items: [{ ...shipment, state: "shipped" }] }),
    })
    renderApp("/orders/ord_1?embedded=1")

    expect(await screen.findByRole("heading", { name: "Pickup at Main Street" })).toBeVisible()
    expect(screen.getByText("Ready for pickup")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Mark picked up" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Prepare for pickup" }))
    expect(screen.getByLabelText("Qty")).toHaveValue(1)
    expect(screen.queryByLabelText("Carrier")).not.toBeInTheDocument()
  })

  it("creates a shipment with what is left to ship", async () => {
    const api = mockApi(handlers())
    renderApp("/orders/ord_1?embedded=1")

    await userEvent.click(await screen.findByRole("button", { name: "Create shipment" }))
    expect(screen.getByLabelText("Qty")).toHaveValue(1)
    await userEvent.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() => expect(api.callsTo("admin.fulfillments.create")).toHaveLength(1))
    expect(api.callsTo("admin.fulfillments.create")[0]?.input).toMatchObject({
      orderId: "ord_1",
      lines: [{ orderLineId: "line_1", quantity: 1 }],
    })
  })

  it("offers no shipment once everything is on one, and no return before a delivery", async () => {
    const [line] = order.lines
    mockApi({
      ...handlers(),
      "admin.returns.list": () => ({ items: [], nextCursor: null }),
      "admin.orders.get": () => ({
        order: { ...order, lines: [{ ...line, shippableQuantity: 0 }] },
      }),
    })
    renderApp("/orders/ord_1?embedded=1")
    expect(await screen.findByText("DHL")).toBeInTheDocument()
    expect(await screen.findByText(/Delivered items can be returned/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Create shipment" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Start return" })).toBeNull()
  })
})
