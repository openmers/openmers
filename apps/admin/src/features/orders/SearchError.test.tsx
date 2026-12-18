import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const base = {
  "admin.orders.list": () => ({ items: [], nextCursor: null }),
  "admin.payments.pendingTransfers": () => ({ items: [] }),
  "admin.payments.methodMismatches": () => ({ items: [] }),
  "admin.orders.createOptions": () => ({ paymentMethods: [], shippingMethods: [] }),
}

describe("order pickers", () => {
  it("shows the customer search error instead of the empty hint", async () => {
    mockApi({
      ...base,
      "admin.me": me(["orders:read", "orders:write", "customers:read"]),
      "admin.customers.list": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    const user = userEvent.setup()
    renderApp("/orders?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New order" }))
    await user.type(screen.getByLabelText("Search customers"), "ada")

    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
    expect(screen.queryByText("No matching customers.")).not.toBeInTheDocument()
  })

  it("shows the variant search error instead of the empty hint", async () => {
    mockApi({
      ...base,
      "admin.me": me(["orders:read", "orders:write", "customers:read"]),
      "admin.orders.searchVariants": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    const user = userEvent.setup()
    renderApp("/orders?embedded=1")

    await user.click(await screen.findByRole("button", { name: "New order" }))
    await user.type(screen.getByLabelText("Search variants"), "pen")

    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
    expect(screen.queryByText("No matching variants.")).not.toBeInTheDocument()
  })
})
