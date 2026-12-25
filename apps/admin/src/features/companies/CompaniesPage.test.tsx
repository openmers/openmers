import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const company = {
  id: "cmp_1",
  name: "Acme",
  taxId: "1234567890",
  taxIdType: "VKN",
  status: "approved",
  paymentTermsDays: 30,
  priceListId: null,
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  contact: { email: "ada@acme.test", name: "Ada" },
  orderCount: 4,
  sales: [{ currency: "USD", amount: 120000 }],
}

describe("CompaniesPage", () => {
  it("lists companies with status and terms", async () => {
    mockApi({
      "admin.me": me(["customers:read"]),
      "admin.companies.list": () => ({ items: [company], nextCursor: null }),
    })
    renderApp("/companies?embedded=1")

    expect(await screen.findByRole("cell", { name: "Acme" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "1234567890" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Ada" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "$1,200.00" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Approved" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "30 days" })).toBeInTheDocument()
  })

  it("sends the search term to the list query", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read"]),
      "admin.companies.list": () => ({ items: [company], nextCursor: null }),
    })
    const user = userEvent.setup()
    renderApp("/companies?embedded=1")

    expect(await screen.findByRole("cell", { name: "Acme" })).toBeInTheDocument()
    await user.type(screen.getByRole("searchbox"), "acme")

    await waitFor(() =>
      expect(api.callsTo("admin.companies.list").at(-1)?.input).toEqual({
        limit: 20,
        q: "acme",
      }),
    )
  })

  it("sorts by orders on the server", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read"]),
      "admin.companies.list": () => ({ items: [company], nextCursor: null }),
    })
    const user = userEvent.setup()
    renderApp("/companies?embedded=1")
    await user.click(await screen.findByRole("button", { name: /Orders/ }))
    await waitFor(() =>
      expect(api.callsTo("admin.companies.list").at(-1)?.input).toMatchObject({ sort: "orders" }),
    )
  })

  it("shows the empty state when no companies exist", async () => {
    mockApi({
      "admin.me": me(["customers:read"]),
      "admin.companies.list": () => ({ items: [], nextCursor: null }),
    })
    renderApp("/companies?embedded=1")

    expect(await screen.findByText("No companies")).toBeInTheDocument()
    expect(screen.getByText("B2B companies appear here.")).toBeInTheDocument()
  })

  it("caps the new company fields at the contract limits", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.companies.list": () => ({ items: [], nextCursor: null }),
      "admin.priceLists.list": () => [],
    })
    const user = userEvent.setup()
    renderApp("/companies?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New company" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    expect(within(dialog).getByLabelText("Name")).toHaveAttribute("maxLength", "200")
    expect(within(dialog).getByLabelText("Tax id")).toHaveAttribute("maxLength", "32")
    expect(within(dialog).getByLabelText("Tax id type")).toHaveAttribute("maxLength", "16")
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument()
  })
})
