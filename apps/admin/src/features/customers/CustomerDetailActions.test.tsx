import { screen } from "@testing-library/react"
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

function renderCustomer(profile: Record<string, unknown>) {
  mockApi({
    "admin.me": me(["customers:read", "customers:write"]),
    "admin.customers.get": () => ({ customer: profile, manageable: true }),
    "admin.customers.notes.list": () => ({ items: [] }),
    "admin.customers.credit.get": () => ({ balance: 0, currency: "USD", entries: [] }),
  })
  renderApp("/customers/cus_1?embedded=1")
}

describe("CustomerDetail state actions", () => {
  it("keeps enable and anonymize for a disabled customer but hides disable", async () => {
    renderCustomer({ ...customer, state: "disabled" })

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Disable account" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Enable account" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Anonymize customer" })).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Merge into another customer" }),
    ).not.toBeInTheDocument()
  })

  it("hides state, anonymize and merge actions for a merged customer", async () => {
    renderCustomer({ ...customer, state: "merged" })

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument()
    for (const name of [
      "Disable account",
      "Enable account",
      "Anonymize customer",
      "Merge into another customer",
    ]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
    }
  })

  it("hides actions for a merged alias even when its state is disabled", async () => {
    renderCustomer({ ...customer, state: "disabled", mergedInto: 42 })

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument()
    for (const name of [
      "Disable account",
      "Enable account",
      "Anonymize customer",
      "Merge into another customer",
    ]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
    }
  })
})
