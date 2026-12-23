import { screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const list = () => ({ items: [], nextCursor: null })

describe("PageHeader", () => {
  it("renders the back button and breadcrumbs", async () => {
    mockApi({ "admin.me": me(["products:read"]), "admin.products.list": list })
    renderApp("/products")

    const nav = await screen.findByRole("navigation", { name: "Breadcrumb" })
    expect(within(nav).getByText("Products")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Go back" })).toBeInTheDocument()
  })

  it("renders section / record title for a detail page", async () => {
    mockApi({
      "admin.me": me(["orders:read"]),
      "admin.orders.get": () => ({
        order: {
          id: "ord_1",
          number: "1001",
          state: "placed",
          paymentStatus: "captured",
          fulfillmentStatus: "unfulfilled",
          currency: "USD",
          totalGross: 0,
          hasPersonalization: false,
          placedAt: 0,
          subtotalNet: 0,
          taxTotal: 0,
          discountTotal: 0,
          shippingTotal: 0,
          paymentFee: 0,
          tip: 0,
          stockException: false,
          lines: [],
          payments: [],
        },
      }),
    })
    renderApp("/orders/ord_1")

    const nav = await screen.findByRole("navigation", { name: "Breadcrumb" })
    expect(await within(nav).findByText("#1001")).toBeInTheDocument()
    expect(within(nav).getByRole("link", { name: "Orders" })).toBeInTheDocument()
  })

  it("is hidden when embedded", async () => {
    mockApi({ "admin.me": me(["products:read"]), "admin.products.list": list })
    renderApp("/products?embedded=1")

    await screen.findByRole("navigation", { name: "Main" })
    expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Go back" })).not.toBeInTheDocument()
  })
})
