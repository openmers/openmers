import { toast } from "@openmers/ui"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const PERMISSIONS = [
  "products:read",
  "products:write",
  "prices:read",
  "prices:write",
  "stock:read",
  "stock:write",
]
const variant = {
  publicId: "var_1",
  sku: "MUG",
  taxCategoryCode: "standard",
  trackInventory: true,
  fulfillmentType: "physical",
  version: 0,
  optionValues: [],
  facetValues: [],
  channels: [],
}
const product = {
  publicId: "prod_1",
  version: 0,
  status: "draft",
  robots: null,
  personalization: null,
  translations: [{ lang: "en", name: "Mug", slug: "mug", description: null }],
  options: [],
  variants: [variant],
  facetValues: [],
  channels: [],
}

function api(shown: object = product) {
  let amount: number | null = null
  let onHand = 3
  return mockApi({
    "admin.me": me(PERMISSIONS),
    "admin.products.get": () => shown,
    "admin.products.create": () => ({ ok: true, publicId: "prod_1", version: 0 }),
    "admin.products.media.get": () => ({ publicId: "prod_1", images: [] }),
    "admin.tax.categories.list": () => ({ items: [{ code: "standard", name: "Standard" }] }),
    "admin.priceLists.list": () => [
      { publicId: "pl_sale", name: "Sale", currency: "USD", type: "sale" },
      { publicId: "pl_base", name: "Base", currency: "USD", type: "base" },
    ],
    "admin.stock.locations.list": () => [
      { publicId: "loc_1", name: "Warehouse", active: true, channelPriority: 0 },
      { publicId: "loc_2", name: "Elsewhere", active: true, channelPriority: null },
    ],
    "admin.prices.get": () =>
      amount === null
        ? []
        : [{ variant: "var_1", priceList: "pl_base", minQty: 1, amount, compareAtAmount: null }],
    "admin.stock.levels.get": () => [{ location: "loc_1", onHand, reserved: 0 }],
    "admin.prices.set": (input) => {
      amount = (input as { items: { amount: number }[] }).items[0]?.amount ?? null
      return [{ index: 0, ok: true, variantPublicId: "var_1", minQty: 1 }]
    },
    "admin.stock.levels.importCsv": () => ({ total: 1, applied: 1, errors: [] }),
    "admin.stock.levels.adjust": (input) => {
      onHand += (input as { delta: number }).delta
      return { ok: true }
    },
  })
}

describe("price and stock of a product", () => {
  it("names a variant by its options, with the SKU below", async () => {
    api({
      ...product,
      options: [
        {
          code: "size",
          name: "Size",
          translations: [{ lang: "en", name: "Size" }],
          values: [{ code: "l", name: "Large", translations: [{ lang: "en", name: "Large" }] }],
        },
      ],
      variants: [{ ...variant, optionValues: [{ option: "size", value: "l" }] }],
    })
    renderApp("/products/prod_1?embedded=1")
    const price = await screen.findByLabelText("Price of MUG in USD")
    expect(price.closest("tr")).toHaveTextContent(/^LargeMUG/)
  })

  it("saves the changed cells: a price in minor units, stock as a difference", async () => {
    const calls = api()
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()
    const price = await screen.findByLabelText("Price of MUG in USD")
    const stock = await screen.findByLabelText("Stock of MUG at Warehouse")
    await waitFor(() => expect(stock).toHaveValue(3))
    expect(screen.queryByLabelText("Stock of MUG at Elsewhere")).toBeNull()
    const save = screen.getByRole("button", { name: "Save prices and stock" })
    expect(save).toBeDisabled()

    await user.type(price, "12.50")
    await user.clear(stock)
    await user.type(stock, "10")
    await user.click(save)
    await waitFor(() => expect(calls.callsTo("admin.stock.levels.adjust")).toHaveLength(1))
    expect(calls.callsTo("admin.prices.set")[0]?.input).toMatchObject({
      priceListPublicId: "pl_base",
      items: [{ variantPublicId: "var_1", amount: 1250 }],
    })
    expect(calls.callsTo("admin.stock.levels.adjust")[0]?.input).toEqual({
      variantPublicId: "var_1",
      locationPublicId: "loc_1",
      delta: 7,
    })
    await waitFor(() => expect(save).toBeDisabled())
    expect(price).toHaveValue("12.50")
  })

  it("refuses a malformed price without writing anything", async () => {
    const calls = api()
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()
    const price = await screen.findByLabelText("Price of MUG in USD")
    await waitFor(() => expect(price).toBeEnabled())
    await user.type(price, "1.234")
    await user.click(screen.getByRole("button", { name: "Save prices and stock" }))
    expect(await screen.findByText("Enter a valid price in every changed row.")).toBeVisible()
    expect(calls.callsTo("admin.prices.set")).toHaveLength(0)
  })

  it("creates a product together with its price and stock", async () => {
    const calls = api()
    renderApp("/products/new?embedded=1")
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText("Title"), "Mug")
    await user.type(await screen.findByLabelText("Price (USD)"), "40")
    await user.type(await screen.findByLabelText("In stock"), "5")
    await user.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() => expect(calls.callsTo("admin.stock.levels.importCsv")).toHaveLength(1))
    expect(calls.callsTo("admin.prices.set")[0]?.input).toMatchObject({
      items: [{ variantPublicId: "var_1", amount: 4000 }],
    })
    expect(calls.callsTo("admin.stock.levels.importCsv")[0]?.input).toEqual({
      csv: 'sku,location,on_hand\n"MUG",loc_1,5',
    })
  })
})
