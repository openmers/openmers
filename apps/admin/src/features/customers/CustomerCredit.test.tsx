import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const customer = {
  id: "cus_1",
  email: "ada@example.com",
  firstName: "Ada",
  lastName: "Lovelace",
  phone: null,
  state: "active",
  createdAt: 1_700_000_000_000,
  emailBouncedAt: null,
  groups: [],
  tags: [],
  addressCount: 0,
  defaultAddressCount: 0,
  orderCount: 0,
  paidTotal: 0,
  currency: "USD",
  lastOrders: [],
  deletionRequestedAt: null,
  legalHold: false,
}

describe("CustomerCredit", () => {
  it("shows balance and ledger, and submits an adjustment", async () => {
    const entry = {
      id: "scr_1",
      amount: 1500,
      currency: "USD",
      reason: "Welcome bonus",
      createdAt: 1_700_000_000_000,
    }
    const entries = [entry]
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.get": () => ({ customer, manageable: true }),
      "admin.customers.notes.list": () => ({ items: [] }),
      "admin.customers.credit.get": () => ({ balance: 1500, currency: "USD", entries }),
      "admin.customers.credit.adjust": (input) => {
        const body = input as { customerId: string; amount: number; reason: string }
        const next = {
          id: "scr_2",
          amount: body.amount,
          currency: "USD",
          reason: body.reason,
          createdAt: 1_700_000_001_000,
        }
        entries.unshift(next)
        return { balance: 2000, entry: next }
      },
    })
    const user = userEvent.setup()
    renderApp("/customers/cus_1?embedded=1")

    expect(await screen.findByText("Welcome bonus")).toBeInTheDocument()
    expect(screen.getAllByText("$15.00")).toHaveLength(2)
    await user.type(screen.getByLabelText("Amount (negative to deduct)"), "12.50")
    await user.type(screen.getByLabelText("Reason"), "Goodwill")
    await user.click(screen.getByRole("button", { name: "Adjust" }))

    await waitFor(() =>
      expect(api.callsTo("admin.customers.credit.adjust")[0]?.input).toEqual({
        customerId: "cus_1",
        amount: 1250,
        reason: "Goodwill",
      }),
    )
  })

  it("sends a negative adjustment in minor units", async () => {
    const entries: unknown[] = []
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.get": () => ({ customer, manageable: true }),
      "admin.customers.notes.list": () => ({ items: [] }),
      "admin.customers.credit.get": () => ({ balance: 1500, currency: "USD", entries }),
      "admin.customers.credit.adjust": (input) => {
        const body = input as { customerId: string; amount: number; reason: string }
        return { balance: 1000, entry: { ...body, id: "scr_2", currency: "USD", createdAt: 1 } }
      },
    })
    const user = userEvent.setup()
    renderApp("/customers/cus_1?embedded=1")

    await screen.findByText("No store credit entries yet.")
    await user.type(screen.getByLabelText("Amount (negative to deduct)"), "-5")
    await user.type(screen.getByLabelText("Reason"), "Correction")
    await user.click(screen.getByRole("button", { name: "Adjust" }))

    await waitFor(() =>
      expect(api.callsTo("admin.customers.credit.adjust")[0]?.input).toEqual({
        customerId: "cus_1",
        amount: -500,
        reason: "Correction",
      }),
    )
  })

  it("marks the amount invalid and explains why the button is disabled", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.get": () => ({ customer, manageable: true }),
      "admin.customers.notes.list": () => ({ items: [] }),
      "admin.customers.credit.get": () => ({ balance: 1500, currency: "USD", entries: [] }),
    })
    const user = userEvent.setup()
    renderApp("/customers/cus_1?embedded=1")

    const amount = await screen.findByLabelText("Amount (negative to deduct)")
    expect(amount).not.toHaveAttribute("aria-invalid")
    await user.type(amount, "0")
    expect(amount).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByText("Amount cannot be zero.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Adjust" })).toBeDisabled()
  })

  it("uses the currency's minor-unit exponent for a 0-decimal currency", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.get": () => ({ customer, manageable: true }),
      "admin.customers.notes.list": () => ({ items: [] }),
      "admin.customers.credit.get": () => ({ balance: 1500, currency: "JPY", entries: [] }),
      "admin.customers.credit.adjust": (input) => {
        const body = input as { customerId: string; amount: number; reason: string }
        return { balance: 2000, entry: { ...body, id: "scr_2", currency: "JPY", createdAt: 1 } }
      },
    })
    const user = userEvent.setup()
    renderApp("/customers/cus_1?embedded=1")

    await screen.findByText("No store credit entries yet.")
    await user.type(screen.getByLabelText("Amount (negative to deduct)"), "500")
    await user.type(screen.getByLabelText("Reason"), "Goodwill")
    await user.click(screen.getByRole("button", { name: "Adjust" }))

    await waitFor(() =>
      expect(api.callsTo("admin.customers.credit.adjust")[0]?.input).toEqual({
        customerId: "cus_1",
        amount: 500,
        reason: "Goodwill",
      }),
    )
  })
})
