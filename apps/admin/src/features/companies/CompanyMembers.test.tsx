import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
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
  members: [],
  creditLimit: null,
  owed: [],
  addresses: [],
}

describe("CompanyMembers", () => {
  it("shows a hint when the customer search has no matches", async () => {
    mockApi({
      "admin.me": me(["customers:read", "customers:write"]),
      "admin.companies.get": () => ({ company }),
      "admin.priceLists.list": () => [],
      "admin.customers.list": () => ({ items: [], nextCursor: null }),
    })
    const user = userEvent.setup()
    renderApp("/companies/cmp_1")

    await user.type(
      await screen.findByRole("searchbox", { name: "Add a customer" }),
      "nobody@example.com",
    )
    expect(await screen.findByText("No matching customers.")).toBeInTheDocument()
  })
})
