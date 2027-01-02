import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const base = {
  "admin.orders.list": () => ({ items: [], nextCursor: null }),
  "admin.payments.pendingTransfers": () => ({ items: [] }),
  "admin.payments.methodMismatches": () => ({ items: [] }),
}

describe("New order", () => {
  it("sends the picked customer, lines, address and the first manual method", async () => {
    const api = mockApi({
      ...base,
      "admin.me": me(["orders:read", "orders:write", "customers:read"]),
      "admin.orders.createOptions": () => ({
        currency: "TRY",
        paymentMethods: [{ code: "bank", name: "Bank transfer", settlesOnConfirm: false, fee: 0 }],
        shippingMethods: [],
      }),
      "admin.companies.forCustomer": () => ({ items: [] }),
      "admin.customers.list": () => ({
        items: [
          {
            id: "cus_1",
            email: "ada@example.com",
            firstName: "Ada",
            lastName: null,
            phone: null,
            state: "active",
            createdAt: 0,
          },
        ],
        nextCursor: null,
      }),
      "admin.orders.searchVariants": () => ({
        items: [
          {
            publicId: "var_1",
            sku: "PEN-1",
            productName: "Pen",
            variantName: "",
            price: null,
            currency: "USD",
          },
        ],
      }),
      "admin.orders.create": () => ({
        reservation: "rsv_1",
        expiresAt: 1,
        order: null,
        instructions: { reference: "rsv_1" },
        totals: { currency: "USD", gross: 1000 },
      }),
    })
    const user = userEvent.setup()
    renderApp("/orders?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New order" }))
    await user.type(screen.getByLabelText("Search customers"), "ada")
    await user.click(await screen.findByRole("button", { name: /ada@example.com/ }))
    await user.type(screen.getByLabelText("Search variants"), "pen")
    await user.click(await screen.findByRole("option", { name: "Pen · PEN-1" }))
    await user.type(screen.getByLabelText("Address"), "1 Main St")
    await user.type(screen.getByLabelText("City"), "Springfield")
    await user.click(screen.getByRole("combobox", { name: "Country" }))
    await user.click(await screen.findByRole("option", { name: "United States" }))
    await user.click(screen.getByRole("button", { name: "Create order" }))

    await waitFor(() =>
      expect(api.callsTo("admin.orders.create").at(-1)?.input).toMatchObject({
        customer: "cus_1",
        lines: [{ variant: "var_1", quantity: 1 }],
        shippingAddress: { addressLine1: "1 Main St", city: "Springfield", country: "US" },
        paymentMethod: "bank",
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Create order" })).not.toBeInTheDocument(),
    )
  })

  it("disables non-approved companies in the company select", async () => {
    mockApi({
      ...base,
      "admin.me": me(["orders:read", "orders:write", "customers:read"]),
      "admin.orders.createOptions": () => ({ paymentMethods: [], shippingMethods: [] }),
      "admin.companies.forCustomer": () => ({
        items: [
          { id: "com_ok", name: "OK Co", status: "approved", role: "admin" },
          { id: "com_sus", name: "Blocked Co", status: "suspended", role: "admin" },
          { id: "com_pen", name: "Pending Co", status: "pending", role: "buyer" },
        ],
      }),
      "admin.customers.list": () => ({
        items: [
          {
            id: "cus_1",
            email: "ada@example.com",
            firstName: "Ada",
            lastName: null,
            phone: null,
            state: "active",
            createdAt: 0,
          },
        ],
        nextCursor: null,
      }),
    })
    const user = userEvent.setup()
    renderApp("/orders?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New order" }))
    expect(screen.getByLabelText("Customer")).toHaveAttribute("aria-label", "Search customers")
    await user.type(screen.getByLabelText("Search customers"), "ada")
    await user.click(await screen.findByRole("button", { name: /ada@example.com/ }))
    expect(screen.getByLabelText("Shipping method")).toBeInTheDocument()
    expect(screen.getByLabelText("Payment method")).toBeInTheDocument()
    expect(screen.getByLabelText("Customer note")).toBeInTheDocument()
    await user.click(screen.getByLabelText("Company"))

    expect(await screen.findByRole("option", { name: "OK Co" })).not.toHaveAttribute(
      "aria-disabled",
    )
    expect(screen.getByRole("option", { name: "Blocked Co · Suspended" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
    expect(screen.getByRole("option", { name: "Pending Co · Pending approval" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })

  it("refuses create when the customer's only company is suspended", async () => {
    mockApi({
      ...base,
      "admin.me": me(["orders:read", "orders:write", "customers:read"]),
      "admin.orders.createOptions": () => ({
        currency: "TRY",
        paymentMethods: [{ code: "bank", name: "Bank transfer", settlesOnConfirm: false, fee: 0 }],
        shippingMethods: [],
      }),
      "admin.companies.forCustomer": () => ({
        items: [{ id: "com_sus", name: "Blocked Co", status: "suspended", role: "admin" }],
      }),
      "admin.customers.list": () => ({
        items: [
          {
            id: "cus_1",
            email: "ada@example.com",
            firstName: "Ada",
            lastName: null,
            phone: null,
            state: "active",
            createdAt: 0,
          },
        ],
        nextCursor: null,
      }),
      "admin.orders.searchVariants": () => ({
        items: [
          {
            publicId: "var_1",
            sku: "PEN-1",
            productName: "Pen",
            variantName: "",
            price: null,
            currency: "USD",
          },
        ],
      }),
    })
    const user = userEvent.setup()
    renderApp("/orders?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New order" }))
    await user.type(screen.getByLabelText("Search customers"), "ada")
    await user.click(await screen.findByRole("button", { name: /ada@example.com/ }))
    await user.type(screen.getByLabelText("Search variants"), "pen")
    await user.click(await screen.findByRole("option", { name: "Pen · PEN-1" }))

    expect(
      await screen.findByText("This customer's company cannot place orders (status or role)."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("combobox", { name: "Company" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Create order" })).toBeDisabled()
  })

  it("is hidden without orders:write", async () => {
    mockApi({ ...base, "admin.me": me(["orders:read"]) })
    renderApp("/orders?embedded=1")
    expect(await screen.findByText("No orders")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "New order" })).not.toBeInTheDocument()
  })
})
