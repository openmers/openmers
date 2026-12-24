import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const NOW = 1_700_000_000_000
const DAY = 86_400_000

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

const saleList = {
  publicId: "pl_sale",
  name: "Seasonal",
  currency: "EUR",
  type: "sale",
  priority: 3,
  startsAt: NOW,
  endsAt: NOW + DAY,
  includesTax: false,
  status: "expired",
  createdAt: NOW,
  updatedAt: NOW,
  customerGroups: [],
}

function handlers(permissions: string[]) {
  return {
    "admin.me": me(permissions),
    "admin.priceLists.list": () => [baseList, saleList],
    "admin.prices.noPrice": () => ({ items: [], nextCursor: null }),
  }
}

describe("PriceListsPage", () => {
  it("lists price lists with type, currency, tax, window and status", async () => {
    const api = mockApi(handlers(["prices:read", "prices:write"]))
    renderApp("/settings/prices?embedded=1")

    expect(await screen.findByRole("link", { name: "Basic" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Seasonal" })).toBeInTheDocument()
    expect(screen.getByText("Base · USD · Includes tax · Priority 0")).toBeInTheDocument()
    expect(screen.getByText(/^Sale · EUR · Priority 3 · .+ – .+/)).toBeInTheDocument()
    expect(screen.getByText("Expired")).toBeInTheDocument()
    expect(api.callsTo("admin.priceLists.list")).toHaveLength(1)
  })

  it("creates a list in another currency that follows the main prices", async () => {
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.priceLists.list": () => [{ ...baseList, isDefault: true }, saleList],
      "admin.priceLists.create": () => ({ ok: true, publicId: "pl_new" }),
      "admin.priceLists.follow": () => ({ ok: true, publicId: "pl_new" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices?embedded=1")

    await user.click(await screen.findByRole("link", { name: "Create price list" }))
    await user.type(screen.getByLabelText("Name"), "Canada")
    await user.click(screen.getByRole("combobox", { name: "Currency" }))
    await user.click(await screen.findByRole("option", { name: "Canadian Dollar (CAD)" }))
    await user.type(await screen.findByLabelText("1 USD in CAD"), "1.4")
    await user.click(screen.getByRole("button", { name: "Create price list" }))

    await waitFor(() =>
      expect(api.callsTo("admin.priceLists.follow")[0]?.input).toEqual({
        publicId: "pl_new",
        follow: { sourcePublicId: "pl_base", rate: 1.4, percent: 0, ending: null, compareAt: true },
      }),
    )
    // The tax setting comes from the list it follows.
    expect(api.callsTo("admin.priceLists.create")[0]?.input).toMatchObject({
      name: "Canada",
      currency: "CAD",
      type: "base",
      includesTax: true,
    })
  })

  it("makes a second list in the shop's currency a sale", async () => {
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.priceLists.create": () => ({ ok: true, publicId: "pl_new" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices/new?embedded=1")
    await user.type(await screen.findByLabelText("Name"), "Winter")
    await user.click(screen.getByRole("combobox", { name: "Currency" }))
    await user.click(await screen.findByRole("option", { name: "US Dollar (USD)" }))
    await user.click(screen.getByRole("button", { name: "Create price list" }))
    await waitFor(() =>
      expect(api.callsTo("admin.priceLists.create")[0]?.input).toMatchObject({ type: "sale" }),
    )
  })

  it("hides write actions without prices:write", async () => {
    mockApi(handlers(["prices:read"]))
    renderApp("/settings/prices?embedded=1")

    expect(await screen.findByRole("link", { name: "Basic" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Create price list" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("link", { name: "Seasonal" }))
    expect(await screen.findByRole("heading", { name: "Seasonal" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()
  })

  it("adds the next page of variants without a price, and drops one that got a price", async () => {
    const row = (sku: string) => ({ variantPublicId: sku, sku, productPublicId: "prod_1" })
    let first = [row("MUG"), row("CAP")]
    mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.prices.noPrice": (input: unknown) =>
        (input as { cursor?: string }).cursor === "p2"
          ? { items: [row("BAG")], nextCursor: null }
          : { items: first, nextCursor: "p2" },
    })
    const user = userEvent.setup()
    const { router } = renderApp("/settings/prices?embedded=1")
    await user.click(await screen.findByRole("button", { name: "Load more" }))
    expect(await screen.findByText("BAG")).toBeInTheDocument()
    expect(screen.getByText("MUG")).toBeInTheDocument()

    first = [row("CAP")]
    await router.options.context.queryClient.invalidateQueries()
    await waitFor(() => expect(screen.queryByText("MUG")).not.toBeInTheDocument())
    expect(screen.getByText("BAG")).toBeInTheDocument()
  })
})
