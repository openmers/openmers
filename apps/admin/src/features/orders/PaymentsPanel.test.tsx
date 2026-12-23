import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const order = {
  id: "ord_1",
  number: "1001",
  state: "placed",
  paymentStatus: "awaiting",
  fulfillmentStatus: "delivered",
  currency: "USD",
  totalGross: 6000,
  hasPersonalization: false,
  placedAt: 1_700_000_000_000,
  subtotalNet: 6000,
  taxTotal: 0,
  discountTotal: 400,
  shippingTotal: 0,
  paymentFee: 0,
  tip: 0,
  stockException: false,
  lines: [],
  payments: [] as object[],
  payableByHand: 6000 as number | null,
  storeCredit: null as object | null,
  failedRefunds: [] as object[],
}

function open(patch: Partial<typeof order>, handlers = {}, permissions = ["orders:write"]) {
  const api = mockApi({
    "admin.me": me(["orders:read", ...permissions]),
    "admin.orders.get": () => ({ order: { ...order, ...patch } }),
    ...handlers,
  })
  renderApp("/orders/ord_1?embedded=1")
  return { api, user: userEvent.setup() }
}

describe("PaymentsPanel", () => {
  it("says which refunds the customer did not get", async () => {
    const at = { amount: 1000, createdAt: 1_700_000_000_000 }
    open({
      failedRefunds: [
        { id: "ref_1", state: "failed", ...at },
        { id: "ref_2", state: "unknown", ...at },
      ],
    })
    expect(await screen.findByText(/Refund of \$10\.00 .*the customer did not get/)).toBeVisible()
    expect(screen.getByText(/did not answer\. It is checked again/)).toBeVisible()
  })

  it("records cash collected at delivery", async () => {
    const { api, user } = open(
      {},
      { "admin.payments.markPaid": () => ({ payment: "pay_1", amount: 6000 }) },
    )
    await user.click(await screen.findByRole("button", { name: "Mark $60.00 as paid" }))
    const dialog = within(await screen.findByRole("dialog"))
    await user.click(dialog.getByRole("button", { name: "Mark as paid" }))
    await waitFor(() =>
      expect(api.callsTo("admin.payments.markPaid")[0]?.input).toEqual({ order: "ord_1" }),
    )
  })

  it("refunds a part of a payment and returns credit to the balance", async () => {
    const { api, user } = open(
      {
        payableByHand: null,
        payments: [
          { id: "pay_1", amount: 6000, currency: "USD", state: "settled", refunded: 1000 },
        ],
        storeCredit: { used: 400, returned: 100 },
      },
      {
        "admin.payments.refund": () => ({ refund: "ref_1", state: "failed" }),
        "admin.payments.refundCredit": () => ({ returned: 300 }),
      },
    )
    await user.click(
      await screen.findByRole("button", { name: "Refund the remaining $50.00 of $60.00" }),
    )
    let dialog = within(await screen.findByRole("dialog"))
    const amount = dialog.getByLabelText("Amount (USD)")
    expect(amount).toHaveValue("50.00")
    await user.clear(amount)
    await user.type(amount, "50.01")
    await user.click(dialog.getByRole("button", { name: "Refund" }))
    expect(await dialog.findByText("Enter an amount up to $50.00.")).toBeInTheDocument()
    expect(api.callsTo("admin.payments.refund")).toHaveLength(0)
    await user.clear(amount)
    await user.type(amount, "12.5")
    await user.click(dialog.getByRole("button", { name: "Refund" }))
    // a refusal keeps the dialog open and never reads as done
    expect(await dialog.findByText("The payment provider refused the refund.")).toBeInTheDocument()
    expect(api.callsTo("admin.payments.refund")[0]?.input).toMatchObject({
      id: "pay_1",
      amount: 1250,
    })
    await user.click(dialog.getByRole("button", { name: "Cancel" }))

    await user.click(
      await screen.findByRole("button", {
        name: "Refund the remaining $3.00 of $4.00 store credit",
      }),
    )
    dialog = within(await screen.findByRole("dialog"))
    await user.click(dialog.getByRole("button", { name: "Refund" }))
    await waitFor(() =>
      expect(api.callsTo("admin.payments.refundCredit")[0]?.input).toMatchObject({
        order: "ord_1",
        amount: 300,
      }),
    )
  })

  it("offers no money action without orders:write", async () => {
    open({ storeCredit: { used: 400, returned: 0 } }, {}, [])
    expect(await screen.findByText("$4.00 store credit")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Refund|as paid/ })).toBeNull()
  })
})
