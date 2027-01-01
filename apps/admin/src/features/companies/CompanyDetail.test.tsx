import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const company = {
  id: "cmp_1",
  name: "Acme",
  taxId: null,
  taxIdType: null,
  status: "approved",
  paymentTermsDays: null,
  priceListId: null,
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  members: [
    {
      id: "mem_1",
      customerId: "cus_1",
      email: "ada@example.com",
      firstName: "Ada",
      lastName: "Lovelace",
      role: "buyer",
      createdAt: 0,
      updatedAt: 0,
    },
  ],
  creditLimit: null,
  approvalLimit: null,
  owed: [],
  addresses: [],
}

describe("CompanyDetail", () => {
  it("renders fields in the main column and members/addresses in the aside", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.companies.get": () => ({ company }),
      "admin.priceLists.list": () => [],
    })
    renderApp("/companies/cmp_1")

    const heading = await screen.findByRole("heading", { name: "Acme" })
    expect(heading.closest("[data-columns]")).not.toBeNull()
    const members = screen.getByRole("heading", { name: "Members" })
    const aside = members.parentElement?.parentElement
    expect(aside).toBe(screen.getByRole("complementary"))
    expect(aside?.contains(screen.getByRole("heading", { name: "Addresses" }))).toBe(true)
    const nav = await screen.findByRole("navigation", { name: "Breadcrumb" })
    expect(within(nav).getByText("Acme")).toBeInTheDocument()
  })

  it("shows the debt and saves a credit limit in the shop's currency", async () => {
    const api = mockApi({
      "admin.me": me(["customers:read", "customers:write", "channels:read"]),
      "admin.companies.get": () => ({
        company: { ...company, owed: [{ amount: 12_500, currency: "USD" }] },
      }),
      "admin.companies.update": () => ({ ok: true, id: "cmp_1", version: 2 }),
      "admin.channels.list": () => [{ code: "main", isDefault: true, defaultCurrency: "USD" }],
      "admin.priceLists.list": () => [],
    })
    const user = userEvent.setup()
    renderApp("/companies/cmp_1")
    expect(await screen.findByText(/Owes now: \$125\.00/)).toBeInTheDocument()
    await user.type(await screen.findByLabelText("Credit limit (USD)"), "500")
    await user.type(await screen.findByLabelText("Orders need approval from (USD)"), "0")
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Company saved")).toBeInTheDocument()
    expect(api.callsTo("admin.companies.update")[0]?.input).toMatchObject({
      patch: {
        creditLimit: { amount: 50_000, currency: "USD" },
        approvalLimit: { amount: 0, currency: "USD" },
      },
    })
  })

  it("shows the price list load error instead of only 'No price list'", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.companies.get": () => ({ company }),
      "admin.priceLists.list": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/companies/cmp_1")

    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "Price list" })).toBeInTheDocument()
  })
})

describe("CompanyFields", () => {
  it("links errors to inputs and caps field lengths", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.companies.get": () => ({ company }),
      "admin.priceLists.list": () => [],
      "admin.companies.update": () => ({ version: 2 }),
    })
    renderApp("/companies/cmp_1")
    const user = userEvent.setup()
    const name = await screen.findByLabelText("Name")
    expect(name).toHaveAttribute("maxLength", "200")
    expect(screen.getByLabelText("Tax id")).toHaveAttribute("maxLength", "32")
    expect(screen.getByLabelText("Tax id type")).toHaveAttribute("maxLength", "16")

    await user.clear(name)
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(name).toHaveAttribute("aria-describedby", "company-name-error")
    expect(document.getElementById("company-name-error")).toHaveTextContent("Name is required.")
    expect(screen.getByLabelText("Tax id")).not.toHaveAttribute("aria-describedby")
  })
})
