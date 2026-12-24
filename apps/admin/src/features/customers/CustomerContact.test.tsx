import { screen, waitFor, within } from "@testing-library/react"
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
  addressCount: 1,
  defaultAddressCount: 1,
  orderCount: 12,
  paidTotal: 0,
  currency: "USD",
  lastOrders: [],
  deletionRequestedAt: null,
  legalHold: false,
}
const address = {
  id: "adr_1",
  label: "Home",
  firstName: "Ada",
  lastName: "Lovelace",
  company: null,
  addressLine1: "Main St 1",
  addressLine2: null,
  city: "Berlin",
  region: null,
  district: null,
  postalCode: "10115",
  country: "DE",
  phone: null,
  taxId: "DE123",
  taxIdType: "vat",
  isDefaultShipping: true,
  isDefaultBilling: false,
}

function open(hasAccount = false) {
  const api = mockApi({
    "admin.me": me(["customers:read", "customers:write", "customers:read_pii"]),
    "admin.customers.get": () => ({ customer, manageable: true }),
    "admin.customers.contact": () => ({
      version: 4,
      email: customer.email,
      firstName: "Ada",
      lastName: "Lovelace",
      phone: null,
      hasAccount,
      marketing: null,
      addresses: [address],
    }),
    "admin.customers.update": () => ({ ok: true, version: 5 }),
    "admin.customers.saveAddress": () => ({ ok: true, version: 5, addressId: "adr_1" }),
    "admin.customers.deleteAddress": () => ({ ok: true, version: 5 }),
    "admin.customers.setMarketing": () => ({ ok: true, changed: true }),
    "admin.customers.notes.list": () => ({ items: [] }),
    "admin.customers.credit.get": () => ({ balance: 0, currency: "USD", entries: [] }),
  })
  renderApp("/customers/cus_1?embedded=1")
  return { api, user: userEvent.setup() }
}

describe("CustomerContact", () => {
  it("corrects the name, and leaves the e-mail to a customer with an account", async () => {
    const { api, user } = open(true)
    await user.click(await screen.findByRole("button", { name: "Edit" }))
    const dialog = within(await screen.findByRole("dialog"))
    expect(dialog.getByLabelText("Email")).toBeDisabled()
    await user.type(dialog.getByLabelText("Phone"), "+4930123456")
    await user.click(dialog.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.customers.update")[0]?.input).toEqual({
        id: "cus_1",
        version: 4,
        firstName: "Ada",
        lastName: "Lovelace",
        phone: "+4930123456",
      }),
    )
  })

  it("corrects an address without losing its label and tax number", async () => {
    const { api, user } = open()
    await user.click(await screen.findByRole("button", { name: "Edit address Main St 1" }))
    const dialog = within(await screen.findByRole("dialog"))
    await user.clear(dialog.getByLabelText("City"))
    await user.type(dialog.getByLabelText("City"), "Hamburg")
    await user.click(dialog.getByLabelText("Default billing address"))
    await user.click(dialog.getByRole("button", { name: "Save address" }))
    await waitFor(() =>
      expect(api.callsTo("admin.customers.saveAddress")[0]?.input).toMatchObject({
        addressId: "adr_1",
        version: 4,
        address: { city: "Hamburg", label: "Home", taxId: "DE123", taxIdType: "vat" },
        defaultShipping: false,
        defaultBilling: true,
      }),
    )
  })

  it("asks once more before deleting an address", async () => {
    const { api, user } = open()
    await user.click(await screen.findByRole("button", { name: "Delete address Main St 1" }))
    expect(api.callsTo("admin.customers.deleteAddress")).toHaveLength(0)
    await user.click(screen.getByRole("button", { name: "Yes, delete it" }))
    await waitFor(() =>
      expect(api.callsTo("admin.customers.deleteAddress")[0]?.input).toEqual({
        id: "cus_1",
        addressId: "adr_1",
        version: 4,
      }),
    )
  })

  it("records marketing consent with how it was given", async () => {
    const { api, user } = open()
    await user.click(await screen.findByRole("button", { name: "Allow marketing emails" }))
    await user.type(screen.getByLabelText("How did they agree?"), "by phone")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.customers.setMarketing")[0]?.input).toEqual({
        id: "cus_1",
        granted: true,
        reason: "by phone",
      }),
    )
    expect(await screen.findByText("Marketing emails allowed")).toBeInTheDocument()
  })

  it("links to all orders of the customer", async () => {
    open()
    const link = await screen.findByRole("link", { name: "See all 12" })
    expect(link).toHaveAttribute("href", expect.stringContaining("customer=cus_1"))
  })
})
