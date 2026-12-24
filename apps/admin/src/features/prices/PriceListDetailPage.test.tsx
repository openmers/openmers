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

function handlers(permissions: string[]) {
  return {
    "admin.me": me(permissions),
    "admin.priceLists.list": () => [baseList],
    "admin.prices.get": () => [],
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
  }
}

async function addVariant(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByRole("searchbox", { name: "Search variants" }), "mug")
  await user.click(await screen.findByRole("button", { name: "Mug · MUG-1" }))
}

describe("PriceListDetailPage", () => {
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
    expect(screen.getByRole("button", { name: "Save rule" })).toBeDisabled()
    await user.clear(rate)
    await user.type(rate, "0.9")
    await user.type(screen.getByLabelText("Prices end in"), "99")
    await user.click(screen.getByRole("button", { name: "Save rule" }))
    await waitFor(() =>
      expect(api.callsTo("admin.priceLists.follow").map((call) => call.input)).toEqual([
        {
          publicId: "pl_eur",
          follow: { sourcePublicId: "pl_base", rate: 0.9, percent: 0, ending: 99 },
          overwrite: false,
        },
      ]),
    )
  })

  it("converts major-unit inputs to minor units and calls prices.set", async () => {
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.prices.set": () => [
        { ok: true, index: 0, value: { variantPublicId: "var_1", minQty: 1 } },
      ],
    })
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_base?embedded=1")

    expect(await screen.findByRole("heading", { name: "Basic" })).toBeInTheDocument()
    await addVariant(user)

    const amount = await screen.findByLabelText("Amount var_1")
    await user.clear(amount)
    await user.type(amount, "12.34")
    const compareAt = screen.getByLabelText("Compare at var_1")
    await user.clear(compareAt)
    await user.type(compareAt, "15")
    await user.click(screen.getByRole("button", { name: "Save prices" }))

    await waitFor(() =>
      expect(api.callsTo("admin.prices.set")[0]?.input).toEqual({
        priceListPublicId: "pl_base",
        items: [{ variantPublicId: "var_1", amount: 1234, compareAtAmount: 1500 }],
      }),
    )
    expect(await screen.findByText("Saved")).toBeInTheDocument()
  })

  it("keeps typed prices when another variant is added", async () => {
    const mug = handlers([])["admin.orders.searchVariants"]().items[0]
    mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.orders.searchVariants": () => ({
        items: [mug, { ...mug, publicId: "var_2", sku: "CUP-1", productName: "Cup" }],
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_base?embedded=1")

    expect(await screen.findByRole("heading", { name: "Basic" })).toBeInTheDocument()
    await addVariant(user)
    await user.type(await screen.findByLabelText("Amount var_1"), "9.5")
    await user.type(screen.getByRole("searchbox", { name: "Search variants" }), "cup")
    await user.click(await screen.findByRole("button", { name: "Cup · CUP-1" }))

    expect(await screen.findByLabelText("Amount var_2")).toBeInTheDocument()
    expect(screen.getByLabelText("Amount var_1")).toHaveValue("9.5")
  })

  it("searches variants by name or SKU and shows the picked name and SKU", async () => {
    const api = mockApi(handlers(["prices:read", "prices:write"]))
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_base?embedded=1")

    expect(await screen.findByRole("heading", { name: "Basic" })).toBeInTheDocument()
    await user.type(screen.getByRole("searchbox", { name: "Search variants" }), "mug")

    const option = await screen.findByRole("button", { name: "Mug · MUG-1" })
    await user.click(option)

    await waitFor(() =>
      expect(api.callsTo("admin.orders.searchVariants").at(-1)?.input).toEqual({
        limit: 8,
        q: "mug",
      }),
    )
    expect(await screen.findByText("Mug · MUG-1")).toBeInTheDocument()
  })

  it("hides the save action and price inputs without prices:write", async () => {
    mockApi(handlers(["prices:read"]))
    const user = userEvent.setup()
    renderApp("/settings/prices/pl_base?embedded=1")

    expect(await screen.findByRole("heading", { name: "Basic" })).toBeInTheDocument()
    await addVariant(user)

    expect(await screen.findByRole("cell", { name: "var_1" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Save prices" })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Amount var_1")).not.toBeInTheDocument()
  })
})
