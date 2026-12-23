import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const draft = {
  id: "drf_1",
  number: "D-1",
  status: "open",
  version: 0,
  currency: "USD",
  note: null,
  customer: null,
  email: "buyer@example.com",
  order: null,
  units: 1,
  sentAt: null,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  lines: [
    {
      variant: null,
      name: "Engraving",
      sku: null,
      physical: false,
      quantity: 1,
      unitPrice: 1250,
      amount: 1250,
    },
  ],
  discount: null,
  shippingMethod: null,
  shippingAmount: null,
  shippingAddress: null,
  billingAddress: null,
  totals: { subtotal: 1250, discount: 0, shipping: 0, tax: 0, gross: 1250 },
  link: "https://shop.test/api/pay/x",
  missing: null,
}
const api = (more: Record<string, () => unknown> = {}) =>
  mockApi({
    "admin.me": me(["orders:read", "orders:write"]),
    "admin.orders.createOptions": () => ({
      currency: "USD",
      paymentMethods: [{ code: "cod", name: "Cash", settlesOnConfirm: true, fee: 0 }],
      shippingMethods: [],
    }),
    "admin.draftOrders.get": () => draft,
    ...more,
  })

describe("draft orders", () => {
  it("saves a free item with a discount", async () => {
    const calls = api({ "admin.draftOrders.create": () => ({ ok: true, id: "drf_1" }) })
    const user = userEvent.setup()
    renderApp("/orders/drafts/new?embedded=1")
    await user.type(
      await screen.findByLabelText("E-mail for the payment link"),
      "buyer@example.com",
    )
    await user.click(screen.getByRole("button", { name: "Add an item not in the catalog" }))
    await user.type(screen.getByLabelText("Name of item 1"), "Engraving")
    await user.click(screen.getByLabelText("Needs delivery"))
    const save = screen.getByRole("button", { name: "Save draft" })
    expect(save).toBeDisabled()
    await user.type(screen.getByLabelText("Price of Engraving"), "12.5")
    await waitFor(() => expect(save).toBeEnabled())
    await user.click(save)
    await waitFor(() =>
      expect(calls.callsTo("admin.draftOrders.create")[0]?.input).toMatchObject({
        customer: null,
        email: "buyer@example.com",
        lines: [{ name: "Engraving", physical: false, quantity: 1, unitPrice: 1250 }],
        discount: null,
        shippingAddress: null,
      }),
    )
    expect(await screen.findByRole("heading", { name: "D-1" })).toBeInTheDocument()
  })

  it("orders the draft here with a manual method", async () => {
    const calls = api({
      "admin.draftOrders.complete": () => ({
        reservation: "rsv_1",
        expiresAt: 1,
        order: { id: "ord_1", number: "1001" },
        instructions: null,
        totals: { currency: "USD", gross: 1250 },
      }),
    })
    const user = userEvent.setup()
    renderApp("/orders/drafts/drf_1?embedded=1")
    const order = await screen.findByRole("button", { name: "Create order" })
    await waitFor(() => expect(order).toBeEnabled())
    await user.click(order)
    await waitFor(() =>
      expect(calls.callsTo("admin.draftOrders.complete")[0]?.input).toEqual({
        id: "drf_1",
        version: 0,
        paymentMethod: "cod",
      }),
    )
  })
})
