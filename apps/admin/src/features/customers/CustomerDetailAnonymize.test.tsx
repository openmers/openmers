import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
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

describe("CustomerDetail anonymize", () => {
  it("explains why an anonymization is blocked", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.customers.get": () => ({ customer, manageable: true }),
      "admin.customers.notes.list": () => ({ items: [] }),
      "admin.customers.credit.get": () => ({ balance: 0, currency: "USD", entries: [] }),
      "admin.customers.anonymize": () => {
        throw new ApiFail("ANONYMIZE_BLOCKED", 409)
      },
    })
    const user = userEvent.setup()
    renderApp("/customers/cus_1?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Anonymize customer" }))
    await user.click(await screen.findByRole("button", { name: "Anonymize" }))

    expect(await screen.findByText(/payment in progress/)).toBeInTheDocument()
  })
})
