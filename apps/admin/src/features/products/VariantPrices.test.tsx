import { toast } from "@openmers/ui"
import { screen, waitFor, within } from "@testing-library/react"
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
  vendor: null,
  productType: null,
  googleCategory: null,
  tags: [],
  personalization: null,
  translations: [{ lang: "en", name: "Mug", slug: "mug", description: null }],
  options: [],
  variants: [variant],
  facetValues: [],
  channels: [],
}

function api(shown: object = product, more: Record<string, (input: unknown) => unknown> = {}) {
  let amount: number | null = null
  let onHand = 3
  return mockApi({
    "admin.me": me(PERMISSIONS),
    "admin.products.get": () => shown,
    "admin.products.update": () => ({ ok: true, publicId: "prod_1", version: 1 }),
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
    ...more,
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
    expect(await screen.findByRole("heading", { name: "Large" })).toBeVisible()
    expect(screen.getAllByText("MUG").length).toBeGreaterThan(0)
  })

  it("saves the changed cells: a price in minor units, stock as a difference", async () => {
    const calls = api()
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()
    const price = await screen.findByLabelText("Price of MUG in USD")
    const stock = await screen.findByLabelText("Stock of MUG at Warehouse")
    await waitFor(() => expect(stock).toHaveValue(3))
    expect(screen.queryByLabelText("Stock of MUG at Elsewhere")).toBeNull()
    const save = screen.getByRole("button", { name: "Save" })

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
    expect(await screen.findByText("Product saved")).toBeVisible()
    expect(price).toHaveValue("12.50")
  })

  it("refuses a malformed price without writing anything", async () => {
    const calls = api()
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()
    const price = await screen.findByLabelText("Price of MUG in USD")
    await waitFor(() => expect(price).toBeEnabled())
    await user.type(price, "1.234")
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Enter a valid price in every changed row.")).toBeVisible()
    expect(calls.callsTo("admin.prices.set")).toHaveLength(0)
  })

  it("sets the price before a discount beside its price", async () => {
    const calls = api()
    renderApp("/products/prod_1/variants/var_1?embedded=1")
    const user = userEvent.setup()
    const price = await screen.findByLabelText("Price of MUG in USD")
    await waitFor(() => expect(price).toBeEnabled())
    await user.type(price, "10")
    await user.click(screen.getByRole("button", { name: "Before discount" }))
    await user.type(screen.getByLabelText("Price before discount in USD"), "15{Enter}")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(calls.callsTo("admin.prices.set")).toHaveLength(1))
    expect(calls.callsTo("admin.prices.set")[0]?.input).toMatchObject({
      items: [{ variantPublicId: "var_1", amount: 1000, compareAtAmount: 1500 }],
    })
  })

  it("prices a whole group at once and edits the selected variants together", async () => {
    const value = (code: string) => ({ code, name: code.toUpperCase(), position: 0 })
    const sized = (id: string, size: string, color: string) => ({
      ...variant,
      publicId: id,
      sku: `${size}-${color}`,
      optionValues: [
        { option: "size", value: size },
        { option: "color", value: color },
      ],
    })
    const calls = api(
      {
        ...product,
        options: [
          { code: "size", name: "Size", position: 0, values: [value("s"), value("m")] },
          { code: "color", name: "Color", position: 1, values: [value("red"), value("blue")] },
        ],
        variants: [
          sized("var_1", "s", "red"),
          sized("var_2", "s", "blue"),
          sized("var_3", "m", "red"),
        ],
      },
      {
        "admin.products.variants.updateMany": () => [
          { ok: true, index: 0, value: { ok: true, publicId: "var_1", version: 1 } },
          { ok: true, index: 1, value: { ok: true, publicId: "var_2", version: 1 } },
        ],
      },
    )
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "All in a table" }))
    const all = await screen.findByLabelText("Price of all S in USD")
    await waitFor(() => expect(all).toBeEnabled())
    await user.type(all, "9")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(calls.callsTo("admin.prices.set")).toHaveLength(1))
    expect(calls.callsTo("admin.prices.set")[0]?.input).toMatchObject({
      items: [
        { variantPublicId: "var_1", amount: 900 },
        { variantPublicId: "var_2", amount: 900 },
      ],
    })

    await user.click(screen.getByRole("checkbox", { name: "Select S" }))
    await user.click(screen.getByRole("button", { name: "Edit 2 selected" }))
    const weight = await screen.findByLabelText("Weight (g)")
    await user.type(weight, "250")
    await user.click(
      within(weight.closest("form") as HTMLElement).getByRole("button", { name: "Save" }),
    )
    await waitFor(() => expect(calls.callsTo("admin.products.variants.updateMany")).toHaveLength(1))
    expect(calls.callsTo("admin.products.variants.updateMany")[0]?.input).toEqual({
      items: ["var_1", "var_2"].map((publicId) => ({
        publicId,
        productPublicId: "prod_1",
        version: 0,
        patch: { weight: 250 },
      })),
    })
  })

  it("creates a product together with its price and stock", async () => {
    const calls = api()
    renderApp("/products/new?embedded=1")
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText("Title"), "Mug")
    await user.type(await screen.findByLabelText("Price of New product in USD"), "40")
    await user.type(await screen.findByLabelText(/^Stock of New product/), "{selectall}5")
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
