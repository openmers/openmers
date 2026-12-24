import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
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

const saleList = {
  publicId: "pl_sale",
  name: "Seasonal",
  currency: "EUR",
  type: "sale",
  priority: 3,
  startsAt: NOW,
  endsAt: null,
  includesTax: false,
  status: "active",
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

describe("PriceListDialogs", () => {
  it("edits name, priority, dates and includesTax without sending currency or type", async () => {
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.priceLists.update": () => ({ ok: true, publicId: "pl_base" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices?embedded=1")

    await user.click(await screen.findByRole("link", { name: "Basic" }))
    await user.click(await screen.findByRole("link", { name: "Edit" }))
    const name = screen.getByLabelText("Name")
    await user.clear(name)
    await user.type(name, "Basic Plus")
    const priority = screen.getByLabelText("Priority")
    await user.clear(priority)
    await user.type(priority, "7")
    await user.click(screen.getByRole("checkbox", { name: "Prices include tax" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.callsTo("admin.priceLists.update")[0]?.input).toEqual({
        publicId: "pl_base",
        patch: {
          name: "Basic Plus",
          priority: 7,
          startsAt: null,
          endsAt: null,
          includesTax: false,
        },
      }),
    )
  })

  it("surfaces the API delete error and never offers deleting a base list", async () => {
    mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.priceLists.delete": () => {
        throw new ApiFail("CONFLICT", 409)
      },
    })
    const user = userEvent.setup()
    renderApp("/settings/prices?embedded=1")

    await user.click(await screen.findByRole("link", { name: "Basic" }))
    expect(await screen.findByRole("link", { name: "Edit" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("link", { name: "Price lists" }))
    await user.click(await screen.findByRole("link", { name: "Seasonal" }))
    await user.click(await screen.findByRole("button", { name: "Delete" }))
    const dialog = await screen.findByRole("dialog", { hidden: true })
    await user.click(within(dialog).getByRole("button", { name: "Delete" }))

    expect(
      await within(dialog).findByText(
        "This price list cannot be deleted (the base list is required).",
      ),
    ).toBeInTheDocument()
  })

  it("links each field error to its input and marks the error as an alert", async () => {
    mockApi(handlers(["prices:read", "prices:write"]))
    const user = userEvent.setup()
    renderApp("/settings/prices?embedded=1")

    await user.click(await screen.findByRole("link", { name: "Create price list" }))
    await user.click(screen.getByRole("button", { name: "Create price list" }))

    const name = screen.getByLabelText("Name")
    expect(name).toHaveAttribute("aria-invalid", "true")
    expect(name).toHaveAttribute("aria-describedby", "name-error")
    expect(screen.getByText("Name is required.")).toHaveAttribute("role", "alert")

    const currency = screen.getByLabelText("Currency")
    expect(currency).toHaveAttribute("aria-invalid", "true")
    expect(currency).toHaveAttribute("aria-describedby", "currency-error")
    expect(screen.getByText("Use a three-letter currency code, e.g. USD.")).toHaveAttribute(
      "role",
      "alert",
    )
  })
  it("gives a contract list to the groups that affect prices", async () => {
    const contract = { ...saleList, publicId: "pl_vip", name: "VIP", type: "contract" }
    const group = (id: string, name: string, affectsCommerce: boolean) => ({
      id,
      name,
      affectsCommerce,
      memberCount: 0,
      createdAt: NOW,
    })
    const api = mockApi({
      ...handlers(["prices:read", "prices:write"]),
      "admin.priceLists.list": () => [
        { ...contract, customerGroups: [{ id: "grp_old", name: "Old friends" }] },
      ],
      "admin.customers.groups.list": () => ({
        items: [
          group("grp_old", "Old friends", true),
          group("grp_new", "Wholesale", true),
          group("grp_news", "Newsletter", false),
        ],
      }),
      "admin.priceLists.update": () => ({ ok: true, publicId: "pl_vip" }),
    })
    const user = userEvent.setup()
    renderApp("/settings/prices?embedded=1")

    expect(await screen.findByText(/Old friends/)).toBeInTheDocument()
    await user.click(await screen.findByRole("link", { name: "VIP" }))
    await user.click(await screen.findByRole("link", { name: "Edit" }))
    await user.click(await screen.findByRole("checkbox", { name: "Wholesale" }))
    await user.click(screen.getByRole("checkbox", { name: "Old friends" }))
    expect(screen.queryByRole("checkbox", { name: "Newsletter" })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.priceLists.update")[0]?.input).toMatchObject({
        patch: { customerGroupIds: ["grp_new"] },
      }),
    )
  })
})
