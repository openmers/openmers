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

const variant = {
  publicId: "var_1",
  sku: "MUG",
  taxCategoryCode: "standard",
  trackInventory: false,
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
const rule = { sourcePublicId: "pl_usd", rate: 50, percent: 0, ending: null, autoRate: true }
type Lira = { amount: number; derived: boolean } | null

function api(start: { lira: Lira; follow: boolean }) {
  let { lira, follow } = start
  const row = (priceList: string, amount: number, derived: boolean) => ({
    variant: "var_1",
    priceList,
    minQty: 1,
    amount,
    compareAtAmount: null,
    derived,
  })
  return mockApi({
    "admin.me": me(["products:read", "products:write", "prices:read", "prices:write"]),
    "admin.products.get": () => product,
    "admin.products.update": () => ({ ok: true, publicId: "prod_1", version: 1 }),
    "admin.products.media.get": () => ({ publicId: "prod_1", images: [] }),
    "admin.tax.categories.list": () => ({ items: [{ code: "standard", name: "Standard" }] }),
    "admin.priceLists.list": () => [
      { publicId: "pl_usd", name: "Base", currency: "USD", type: "base", isDefault: true },
      {
        publicId: "pl_try",
        name: "Lira",
        currency: "TRY",
        type: "base",
        isDefault: false,
        follow: follow ? rule : null,
      },
    ],
    "admin.priceLists.rates": () => ({ day: "2026-12-24", lira: { TRY: 1, USD: 50 } }),
    "admin.priceLists.follow": () => {
      follow = true
      lira ??= { amount: 125_000, derived: true }
      return { ok: true, publicId: "pl_try" }
    },
    "admin.prices.get": () => [
      row("pl_usd", 2500, false),
      ...(lira ? [row("pl_try", lira.amount, lira.derived)] : []),
    ],
    "admin.prices.set": () => [{ index: 0, ok: true, variantPublicId: "var_1", minQty: 1 }],
    "admin.prices.clear": () => ({ cleared: 1 }),
  })
}

const LIRA = "Price of MUG in TRY"
const SOURCE = "How MUG is priced in TRY"

async function choose(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole("combobox", { name: SOURCE }))
  await user.click(await screen.findByRole("option", { name }))
}

describe("a price by the exchange rate", () => {
  it("is switched on from the product, and typed prices of others stay", async () => {
    const calls = api({ lira: null, follow: false })
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()
    await choose(user, "By exchange rate")
    await user.click(await screen.findByRole("button", { name: "By exchange rate" }))
    await waitFor(() => expect(screen.getByLabelText(LIRA)).toHaveValue("1250.00"))
    expect(calls.callsTo("admin.priceLists.follow")[0]?.input).toEqual({
      publicId: "pl_try",
      follow: rule,
    })
    expect(screen.getByText("1 USD = 50 TRY")).toBeInTheDocument()
    // follows the price being typed, before it is saved
    const main = screen.getByLabelText("Price of MUG in USD")
    await user.clear(main)
    await user.type(main, "30")
    expect(screen.getByLabelText(LIRA)).toHaveValue("1500.00")
  })

  it("changes between fixed and by rate for one variant", async () => {
    const calls = api({ lira: { amount: 99_900, derived: false }, follow: true })
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()
    await waitFor(async () => expect(await screen.findByLabelText(LIRA)).toHaveValue("999.00"))
    await choose(user, "By exchange rate")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(calls.callsTo("admin.prices.clear")[0]?.input).toEqual({
        priceListPublicId: "pl_try",
        variantPublicIds: ["var_1"],
      }),
    )
    expect(calls.callsTo("admin.prices.set")).toHaveLength(0)
  })

  it("leaves a price field emptied again alone", async () => {
    const calls = api({ lira: null, follow: false })
    renderApp("/products/prod_1?embedded=1")
    const user = userEvent.setup()
    const lira = await screen.findByLabelText(LIRA)
    await waitFor(() => expect(lira).toBeEnabled())
    await user.type(lira, "5")
    await user.clear(lira)
    await user.click(screen.getByRole("button", { name: "Save" }))
    await screen.findByText("Product saved")
    expect(calls.callsTo("admin.prices.set")).toHaveLength(0)
    expect(calls.callsTo("admin.prices.clear")).toHaveLength(0)
  })
})
