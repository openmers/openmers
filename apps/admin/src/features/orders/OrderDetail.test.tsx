import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const order = {
  id: "ord_1",
  number: "1001",
  state: "placed",
  paymentStatus: "captured",
  fulfillmentStatus: "unfulfilled",
  currency: "USD",
  totalGross: 12_550,
  hasPersonalization: false,
  placedAt: 1_700_000_000_000,
  subtotalNet: 10_000,
  taxTotal: 2_050,
  discountTotal: 500,
  shippingTotal: 1_000,
  paymentFee: 300,
  tip: 0,
  stockException: false,
  lines: [
    {
      id: "line_1",
      name: "Sneaker",
      sku: "SNK-1",
      quantity: 2,
      unitPriceNet: 5_000,
      unitPriceGross: 6_025,
      personalization: null,
      labels: {},
      images: {},
    },
  ],
  payments: [],
}

describe("OrderDetail", () => {
  it("renders lines and totals for the requested order", async () => {
    const api = mockApi({ "admin.me": me(["orders:read"]), "admin.orders.get": () => ({ order }) })
    renderApp("/orders/ord_1?embedded=1")

    expect(await screen.findByRole("heading", { name: "Order 1001" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Sneaker" })).toBeInTheDocument()
    // subtotal + shipping + payment fee = total; tax and discount are listed as already inside it
    expect(screen.getByText("$115.50")).toBeInTheDocument()
    expect(screen.getByText("$5.00")).toBeInTheDocument()
    expect(screen.getByText("$7.00")).toBeInTheDocument()
    expect(screen.getByText("$3.00")).toBeInTheDocument()
    expect(screen.getByText("$20.50")).toBeInTheDocument()
    expect(screen.getByText("$125.50")).toBeInTheDocument()
    expect(api.callsTo("admin.orders.get")[0]?.input).toEqual({ id: "ord_1" })
  })

  it("links a tag add error to the max-length tag input", async () => {
    mockApi({
      "admin.me": me(["orders:read", "orders:write"]),
      "admin.orders.get": () => ({ order: { ...order, tags: [] } }),
      "admin.orders.tags.add": () => {
        throw new ApiFail("INVALID_INPUT", 400, "tag is not allowed")
      },
    })
    renderApp("/orders/ord_1?embedded=1")
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "Add tag" }))
    const input = await screen.findByLabelText("New order tag")
    expect(input).toHaveAttribute("maxlength", "64")
    expect(input).not.toHaveAttribute("aria-invalid")

    await user.type(input, "urgent")
    await user.click(screen.getByRole("button", { name: "Add" }))

    const alerts = await screen.findAllByRole("alert")
    const tagError = alerts.find((alert) => alert.id === "orders-tag-error")
    expect(tagError).toHaveTextContent("Tag is not allowed.")
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(input).toHaveAttribute("aria-describedby", "orders-tag-error")
  })

  it("shows the personalization values of a line", async () => {
    const lines = [
      {
        ...order.lines[0],
        personalization: { engraving: "Ada", gift: true, photo: "med_1" },
        labels: { engraving: "Engraving text" },
        images: { photo: "https://media.test/signed" },
      },
    ]
    mockApi({
      "admin.me": me(["orders:read"]),
      "admin.orders.get": () => ({ order: { ...order, lines } }),
    })
    renderApp("/orders/ord_1?embedded=1")

    expect(await screen.findByText("Engraving text: Ada")).toBeInTheDocument()
    expect(screen.getByText("gift: yes")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Sneaker photo" })).toHaveAttribute(
      "src",
      "https://media.test/signed",
    )
  })

  it("warns when stock could not be reserved", async () => {
    mockApi({
      "admin.me": me(["orders:read"]),
      "admin.orders.get": () => ({ order: { ...order, stockException: true } }),
    })
    renderApp("/orders/ord_1?embedded=1")

    expect(await screen.findByText(/Stock was not reserved for this order/i)).toBeInTheDocument()
  })

  it("shows the snapshotted payment terms only when set", async () => {
    mockApi({
      "admin.me": me(["orders:read"]),
      "admin.orders.get": () => ({ order: { ...order, paymentTermsDays: 30 } }),
    })
    renderApp("/orders/ord_1?embedded=1")
    expect(await screen.findByText("Payment terms: Net 30 days")).toBeInTheDocument()
  })

  it("hides payment terms when the order has none", async () => {
    mockApi({
      "admin.me": me(["orders:read"]),
      "admin.orders.get": () => ({ order: { ...order, paymentTermsDays: null } }),
    })
    renderApp("/orders/ord_1?embedded=1")
    expect(await screen.findByRole("heading", { name: "Order 1001" })).toBeInTheDocument()
    expect(screen.queryByText(/Payment terms:/)).not.toBeInTheDocument()
  })

  it("renders a guest order with no address, no SKU, no notes and an untracked shipment", async () => {
    const guest = {
      ...order,
      shippingAddress: null,
      lines: [{ ...order.lines[0], sku: null, personalization: null }],
      fulfillments: [],
    }
    const shipment = {
      id: "ful_1",
      state: "pending",
      kind: "physical",
      carrier: null,
      trackingNumber: null,
      trackingUrlTemplate: null,
      deliveredAt: null,
      createdAt: 1_700_000_000_000,
      lines: [{ orderLineId: "line_1", quantity: 1 }],
    }
    mockApi({
      "admin.me": me(["orders:read", "orders:write"]),
      "admin.orders.get": () => ({ order: guest }),
      "admin.orders.notes.list": () => ({ items: [] }),
      "admin.fulfillments.list": () => ({ items: [shipment] }),
    })
    renderApp("/orders/ord_1?embedded=1")

    expect(await screen.findByRole("heading", { name: "Order 1001" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Sneaker" })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole("cell", { name: "-" })).toHaveLength(3))
  })
})
