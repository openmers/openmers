import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const line = {
  id: "line_1",
  name: "Pen",
  sku: "P-1",
  quantity: 1,
  unitPriceGross: 1000,
  images: {},
}
const order = {
  id: "ord_1",
  number: "1001",
  state: "placed",
  paymentStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  currency: "USD",
  totalGross: 1000,
  shippingTotal: 0,
  taxTotal: 0,
  discountTotal: 0,
  paymentFee: 0,
  tip: 0,
  placedAt: 1_700_000_000_000,
  payments: [],
  tags: [],
  lines: [{ ...line, shippableQuantity: 1, personalization: null }],
}

const open = (over: Record<string, unknown> = {}) => {
  let hold: unknown = over.hold ?? null
  const api = mockApi({
    "admin.me": me(["orders:read", "orders:write"]),
    "admin.orders.get": () => ({ order: { ...order, hold } }),
    "admin.fulfillments.list": () => ({ items: [] }),
    "admin.orders.hold": (input) => {
      hold = { ...(input as { reason: string }), at: 1 }
      return { ok: true }
    },
    "admin.orders.release": () => {
      hold = null
      return { ok: true }
    },
    "admin.orders.customerLink": () => ({ url: "https://shop.test/order?token=otk_1" }),
    "admin.draftOrders.fromOrder": () => ({ ok: true, id: "drf_1" }),
  })
  renderApp("/orders/ord_1?embedded=1")
  return api
}

describe("OrderMoreActions", () => {
  it("puts shipping on hold with a reason and releases it", async () => {
    const api = open()
    const user = userEvent.setup()
    expect(await screen.findByRole("button", { name: "Create shipment" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "More" }))
    await user.click(await screen.findByRole("menuitem", { name: "Put shipping on hold" }))
    expect(await screen.findByRole("button", { name: "Put on hold" })).toBeDisabled()
    await user.type(screen.getByLabelText("Reason for the hold"), "Check the address")
    await user.click(screen.getByRole("button", { name: "Put on hold" }))

    expect(await screen.findByText("Shipping is on hold: Check the address")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Create shipment" })).not.toBeInTheDocument()
    expect(api.callsTo("admin.orders.hold")[0]?.input).toEqual({
      id: "ord_1",
      reason: "Check the address",
    })
    await user.click(screen.getByRole("button", { name: "Release" }))
    expect(await screen.findByRole("button", { name: "Create shipment" })).toBeInTheDocument()
  })

  it("duplicates the order and opens the customer's page", async () => {
    const api = open()
    const opened = vi.fn()
    vi.stubGlobal("open", opened)
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "More" }))
    await user.click(await screen.findByRole("menuitem", { name: "Open the customer's page" }))
    await waitFor(() =>
      expect(opened).toHaveBeenCalledWith(
        "https://shop.test/order?token=otk_1",
        "_blank",
        "noopener",
      ),
    )
    await user.click(await screen.findByRole("button", { name: "More" }))
    await user.click(await screen.findByRole("menuitem", { name: "Duplicate as a draft" }))
    await waitFor(() =>
      expect(api.callsTo("admin.draftOrders.fromOrder")[0]?.input).toEqual({ order: "ord_1" }),
    )
  })
})
