import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const admin = me(["stock:read", "stock:write", "orders:read"])
const order = {
  id: "sto_1",
  number: "TR-1",
  kind: "transfer",
  status: "open",
  source: { id: "loc_1", name: "Depot" },
  supplier: null,
  location: { id: "loc_2", name: "Shop" },
  currency: null,
  reference: null,
  note: null,
  carrier: null,
  trackingNumber: null,
  expectedAt: null,
  sentAt: 1_700_000_000_000,
  finishedAt: null,
  createdAt: 1_700_000_000_000,
  version: 1,
  items: [
    {
      variantId: "var_1",
      sku: "MUG-1",
      productName: "Mug",
      quantity: 6,
      received: 2,
      rejected: 1,
      unitCost: null,
    },
  ],
}

describe("stock orders", () => {
  it("creates a transfer between two locations with the picked variant", async () => {
    const api = mockApi({
      "admin.me": admin,
      "admin.stock.locations.list": () => [
        { publicId: "loc_1", name: "Depot" },
        { publicId: "loc_2", name: "Shop" },
      ],
      "admin.orders.searchVariants": () => ({
        items: [
          {
            publicId: "var_1",
            sku: "MUG-1",
            productName: "Mug",
            variantName: "",
            price: null,
            currency: "USD",
          },
        ],
      }),
      "admin.stockOrders.create": () => ({ ok: true, id: "sto_1" }),
      "admin.stockOrders.get": () => order,
    })
    const user = userEvent.setup()
    renderApp("/stock/orders/new?embedded=1")
    const save = await screen.findByRole("button", { name: "Save draft" })
    expect(save).toBeDisabled()
    await user.type(screen.getByLabelText("Search variants"), "mug")
    await user.click(await screen.findByRole("button", { name: "Mug · MUG-1" }))
    const quantity = screen.getByLabelText("Quantity of MUG-1")
    await user.clear(quantity)
    await user.type(quantity, "6")
    await user.type(screen.getByLabelText("Reference"), "Spring")
    await waitFor(() => expect(save).toBeEnabled())
    await user.click(save)
    await waitFor(() =>
      expect(api.callsTo("admin.stockOrders.create")[0]?.input).toMatchObject({
        kind: "transfer",
        sourceLocationPublicId: "loc_1",
        locationPublicId: "loc_2",
        reference: "Spring",
        items: [{ variantPublicId: "var_1", quantity: 6 }],
      }),
    )
    expect(await screen.findByRole("heading", { name: "TR-1" })).toBeInTheDocument()
  })

  it("receives a part and never more than is missing", async () => {
    const api = mockApi({
      "admin.me": admin,
      "admin.stockOrders.get": () => order,
      "admin.stockOrders.receive": () => ({ ok: true, status: "open" }),
    })
    const user = userEvent.setup()
    renderApp("/stock/orders/sto_1?embedded=1")
    expect(await screen.findByText("Partly received")).toBeInTheDocument()
    const arrived = screen.getByLabelText("Arrived MUG-1")
    const receive = screen.getByRole("button", { name: "Receive" })
    await user.type(arrived, "4")
    expect(receive).toBeDisabled()
    await user.clear(arrived)
    await user.type(arrived, "2")
    await user.type(screen.getByLabelText("Refused MUG-1"), "1")
    await user.click(receive)
    await waitFor(() =>
      expect(api.callsTo("admin.stockOrders.receive")[0]?.input).toEqual({
        id: "sto_1",
        version: 1,
        items: [{ variantPublicId: "var_1", received: 2, rejected: 1 }],
      }),
    )
  })

  it("lists purchase orders and adds a supplier", async () => {
    const api = mockApi({
      "admin.me": admin,
      "admin.suppliers.list": () => ({ items: [], nextCursor: null }),
      "admin.suppliers.create": () => ({ ok: true, id: "sup_1" }),
    })
    const user = userEvent.setup()
    renderApp("/stock/suppliers?embedded=1")
    await user.click(await screen.findByRole("button", { name: "New supplier" }))
    await user.type(screen.getByLabelText("Name"), "Acme")
    await user.type(screen.getByLabelText("E-mail"), "sales@example.com")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.suppliers.create")[0]?.input).toMatchObject({
        name: "Acme",
        email: "sales@example.com",
      }),
    )
    expect(await screen.findByRole("button", { name: "New supplier" })).toBeInTheDocument()
  })
})
