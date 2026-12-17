import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const customer = {
  id: "cus_shared",
  email: "shared@example.com",
  firstName: "Grace",
  lastName: "Hopper",
  phone: null,
  state: "active",
  createdAt: 1_700_000_000_000,
  emailBouncedAt: 1_700_000_000_000,
  groups: [],
  tags: ["vip"],
  addressCount: 0,
  defaultAddressCount: 0,
  orderCount: 0,
  paidTotal: 0,
  currency: "USD",
  lastOrders: [],
  deletionRequestedAt: null,
  legalHold: false,
}

describe("CustomerDetail for a customer shared with unmanaged channels", () => {
  it("hides write controls and explains why", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write", "customers:read_pii"]),
      "admin.customers.get": () => ({ customer, manageable: false }),
      "admin.customers.notes.list": () => ({ items: [] }),
      "admin.customers.credit.get": () => ({ balance: 0, currency: "USD", entries: [] }),
    })
    renderApp("/customers/cus_shared?embedded=1")

    expect(await screen.findByRole("heading", { name: "Grace Hopper" })).toBeInTheDocument()
    expect(
      screen.getByText("This customer also belongs to channels you cannot manage."),
    ).toBeInTheDocument()
    for (const name of ["Anonymize customer", "Disable account", "Add tag", "Add note"]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole("button", { name: "Remove tag vip" })).not.toBeInTheDocument()
    expect(screen.getByRole("switch", { name: "Legal hold" })).toBeDisabled()
  })
})
