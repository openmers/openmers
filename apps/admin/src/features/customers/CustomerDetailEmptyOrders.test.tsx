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

describe("CustomerDetail with no orders", () => {
  it("shows an empty state instead of the orders table", async () => {
    mockApi({
      "admin.me": me(["customers:read"]),
      "admin.customers.get": () => ({ customer, manageable: true }),
      "admin.customers.notes.list": () => ({ items: [] }),
      "admin.customers.credit.get": () => ({ balance: 0, currency: "USD", entries: [] }),
    })
    renderApp("/customers/cus_1?embedded=1")

    expect(await screen.findByText("No orders yet.")).toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })
})
