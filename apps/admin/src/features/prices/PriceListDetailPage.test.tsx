import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const NOW = 1_700_000_000_000

const baseList = {
  publicId: "pl_base",
  name: "Basic",
  currency: "USD",
  type: "base",
  priority: 0,
  startsAt: null,
  endsAt: null,
  includesTax: true,
  status: "active",
  createdAt: NOW,
  updatedAt: NOW,
  customerGroups: [],
}

const priced = (id: string, productName: string, amount: number | null, origin: string) => ({
  variantPublicId: id,
  productPublicId: "prod_1",
  productName,
  variantName: "",
  sku: `${productName.toUpperCase()}-1`,
  thumbnailUrl: null,
  origin,
  amount,
  compareAtAmount: null,
  mainAmount: 1000,
})

function handlers(permissions: string[]) {
  return {
    "admin.me": me(permissions),
    "admin.priceLists.list": () => [baseList],
    "admin.prices.list": () => ({
      items: [priced("var_1", "Mug", 900, "fixed"), priced("var_2", "Cup", 1330, "rule")],
      nextCursor: null,
    }),
  }
}

describe("PriceListDetailPage", () => {
  it("follows the bank's rate every day unless the rate is typed in", async () => {
    const euro = { ...baseList, publicId: "pl_eur", name: "Europe", currency: "EUR" }
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.priceLists.list": () => [{ ...baseList, isDefault: true }, euro],
      "admin.priceLists.rates": () => ({ day: "2026-12-24", lira: { TRY: 1, USD: 45, EUR: 50 } }),
      "admin.priceLists.follow": () => ({ ok: true, publicId: "pl_eur" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_eur?embedded=1")
    await user.click(await screen.findByRole("combobox", { name: "Take prices from" }))
    await user.click(await screen.findByRole("option", { name: "Basic (USD)" }))
    const rate = await screen.findByLabelText("1 USD in EUR")
    await waitFor(() => expect(rate).toHaveValue("0.9"))
    expect(rate).toBeDisabled()
    await user.click(screen.getByRole("button", { name: "Save rule" }))
    await waitFor(() =>
      expect(api.callsTo("admin.priceLists.follow")[0]?.input).toMatchObject({
        follow: { rate: 0.9, autoRate: true },
      }),
    )
    await user.click(screen.getByRole("switch", { name: "Update the rate every day" }))
    expect(rate).toBeEnabled()
    expect(rate).toHaveValue("0.9")
  })

  it("saves a rule that takes the prices from another list", async () => {
    const euro = { ...baseList, publicId: "pl_eur", name: "Europe", currency: "EUR" }
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.priceLists.list": () => [{ ...baseList, isDefault: true }, euro],
      "admin.priceLists.follow": () => ({ ok: true, publicId: "pl_eur" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_eur?embedded=1")
    await user.click(await screen.findByRole("combobox", { name: "Take prices from" }))
    await user.click(await screen.findByRole("option", { name: "Basic (USD)" }))
    const rate = await screen.findByLabelText("1 USD in EUR")
    await user.clear(rate)
    await user.type(rate, "0")
    expect(screen.getByText("Enter an exchange rate above 0.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Save rule" })).toBeDisabled()
    await user.clear(rate)
    await user.type(rate, "0.9")
    const percent = screen.getByLabelText("Price adjustment (%)")
    await user.clear(percent)
    await user.type(percent, "5")
    await user.type(screen.getByLabelText("Prices end in"), "99")
    expect(screen.getByText(/^Example: .*100\.00.* becomes .*85\.99/)).toBeInTheDocument()
    await user.click(screen.getByRole("switch", { name: "Include the price before discount" }))
    await user.click(screen.getByRole("button", { name: "Save rule" }))
    await waitFor(() =>
      expect(api.callsTo("admin.priceLists.follow").map((call) => call.input)).toEqual([
        {
          publicId: "pl_eur",
          follow: {
            sourcePublicId: "pl_base",
            rate: 0.9,
            percent: -5,
            ending: 99,
            compareAt: false,
          },
          overwrite: false,
        },
      ]),
    )
  })

  it("writes the changed prices and clears the emptied ones", async () => {
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.prices.set": () => [{ ok: true, index: 0, value: {} }],
      "admin.prices.clear": () => ({ cleared: 1 }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_base?embedded=1")

    const mug = await screen.findByLabelText("Price of Mug")
    expect(mug).toHaveValue("9.00")
    expect(screen.queryByRole("button", { name: "Save prices" })).not.toBeInTheDocument()
    await user.clear(mug)
    await user.type(mug, "12.34")
    await user.type(screen.getByLabelText("Price before discount of Mug"), "15")
    await user.clear(screen.getByLabelText("Price of Cup"))
    await user.click(screen.getByRole("button", { name: "Save prices" }))

    await waitFor(() =>
      expect(api.callsTo("admin.prices.clear")[0]?.input).toEqual({
        priceListPublicId: "pl_base",
        variantPublicIds: ["var_2"],
      }),
    )
    expect(api.callsTo("admin.prices.set").map((call) => call.input)).toEqual([
      {
        priceListPublicId: "pl_base",
        items: [{ variantPublicId: "var_1", amount: 1234, compareAtAmount: 1500 }],
      },
    ])
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Save prices" })).not.toBeInTheDocument(),
    )
  })

  it("keeps typed prices while searching and points at one it cannot read", async () => {
    const api = mockApi(handlers(["prices:read", "prices:write"]))
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_base?embedded=1")

    const mug = await screen.findByLabelText("Price of Mug")
    await user.clear(mug)
    await user.type(mug, "x")
    await user.type(screen.getByRole("searchbox", { name: "Search by name or SKU" }), "mu")
    await waitFor(() =>
      expect(api.callsTo("admin.prices.list").at(-1)?.input).toMatchObject({ q: "mu" }),
    )
    expect(screen.getByLabelText("Price of Mug")).toHaveValue("x")
    await user.click(screen.getByRole("button", { name: "Save prices" }))
    expect(await screen.findByText("Enter a valid price.")).toHaveAttribute("role", "alert")
    expect(api.callsTo("admin.prices.set")).toHaveLength(0)
  })

  it("imports a file and lists the rows it could not use", async () => {
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.prices.importCsv": () => ({
        total: 3,
        applied: 1,
        unchanged: 1,
        errors: [{ line: 4, message: 'sku "NOPE" not found' }],
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_base?embedded=1")
    await user.click(await screen.findByRole("link", { name: "Import" }))
    await user.type(await screen.findByLabelText("CSV text"), "sku,price{enter}MUG-1,5")
    await user.click(screen.getByRole("button", { name: "Import" }))
    expect(await screen.findByText("Unchanged: 1")).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "4" })).toBeInTheDocument()
    expect(api.callsTo("admin.prices.importCsv")[0]?.input).toEqual({
      priceListPublicId: "pl_base",
      csv: "sku,price\nMUG-1,5",
    })
  })

  it("shows prices as text without prices:write", async () => {
    mockApi(handlers(["prices:read"]))
    renderApp("/settings/prices/pl_base?embedded=1")
    expect(await screen.findByText("MUG-1")).toBeInTheDocument()
    expect(screen.queryByLabelText("Price of Mug")).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Import" })).not.toBeInTheDocument()
  })
})
