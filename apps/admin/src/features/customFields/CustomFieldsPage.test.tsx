import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const field = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  entity: "product",
  key: name.toLowerCase(),
  name,
  description: null,
  type: "text",
  list: false,
  translated: false,
  rules: {},
  public: true,
  labels: {},
  ...extra,
})

function open(permissions = ["settings:read", "settings:write"], path = "/product") {
  const api = mockApi({
    "admin.me": me(permissions),
    "admin.fieldDefinitions.list": () => ({
      items: [
        field("fld_1", "Material"),
        field("fld_2", "Care", { list: true }),
        field("fld_3", "Size chart", { entity: "variant", type: "url", public: false }),
      ],
    }),
    "admin.products.labels": () => ({
      vendors: [],
      types: ["Coffee"],
      tags: [],
      categories: ["Food > Tea"],
    }),
    "admin.contentTypes.list": () => ({ items: [] }),
    "admin.fieldDefinitions.create": () => ({ item: field("fld_4", "Fabric") }),
    "admin.fieldDefinitions.update": () => ({ item: field("fld_1", "Material") }),
    "admin.fieldDefinitions.order": () => ({ items: [] }),
    "admin.fieldDefinitions.delete": () => ({ ok: true }),
  })
  renderApp(`/settings/custom-fields${path}?embedded=1`)
  return api
}

describe("Custom fields settings", () => {
  it("counts the fields of each kind of record and opens one kind", async () => {
    open(undefined, "")
    const products = await screen.findByRole("link", { name: "Products" })
    expect(products.closest("li")).toHaveTextContent("Products2")
    expect(screen.queryByText("Material")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("link", { name: "Variants" }))
    expect(await screen.findByText("Size chart")).toBeInTheDocument()
    expect(screen.getByText(/In the shop: Hidden/)).toBeInTheDocument()
  })

  it("creates a choice list in a form from below the page", async () => {
    const api = open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "New field" }))
    // nothing typed, nothing to save
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText("Name"), "Fabric")
    const save = screen.getByRole("button", { name: "Save" })
    await user.click(screen.getByRole("combobox", { name: /^Type/ }))
    await user.type(screen.getByRole("combobox", { name: "Search types" }), "choice{Enter}")
    // a list of choices without a choice is not one
    expect(save).toBeDisabled()
    await user.click(screen.getByLabelText("Choice 1"))
    await user.paste("Cotton\nLinen")
    await user.click(save)
    await waitFor(() =>
      expect(api.callsTo("admin.fieldDefinitions.create")[0]?.input).toMatchObject({
        entity: "product",
        name: "Fabric",
        type: "text",
        public: true,
        rules: { choices: ["Cotton", "Linen"] },
      }),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("takes a list of a measurement, and a customer never reaches the shop", async () => {
    const api = open()
    const user = userEvent.setup()
    const create = async (name: string, type: string, more?: () => Promise<void>) => {
      await user.click(await screen.findByRole("button", { name: "New field" }))
      await user.type(screen.getByLabelText("Name"), name)
      await user.click(screen.getByRole("combobox", { name: /^Type/ }))
      await user.type(screen.getByRole("combobox", { name: "Search types" }), `${type}{Enter}`)
      await more?.()
      await user.click(screen.getByRole("button", { name: "Save" }))
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    }
    await create("Heat", "temperature", async () => {
      await user.click(screen.getByRole("button", { name: "One value or a list" }))
      await user.click(await screen.findByRole("menuitemradio", { name: "List of values" }))
      await user.type(screen.getByLabelText("Most entries"), "3")
      await user.type(screen.getByLabelText("Lowest value"), "-20")
    })
    await create("Maker", "customer", async () => {
      expect(screen.queryByLabelText("Show in the shop")).not.toBeInTheDocument()
    })
    const inputs = api.callsTo("admin.fieldDefinitions.create").map(({ input }) => input)
    expect(inputs).toMatchObject([
      { type: "measurement", list: true, rules: { measure: "temperature", min: -20, most: 3 } },
      { type: "reference", public: false, rules: { to: "customer" } },
    ])
  })

  it("says where a field is used and for which categories", async () => {
    const api = open(["settings:read", "settings:write", "products:read"])
    const user = userEvent.setup()
    await user.click(await screen.findByRole("link", { name: "Care" }))
    // a list is no condition
    await user.click(await screen.findByLabelText("Filter the product list by it"))
    expect(screen.queryByLabelText("Use as a condition in collections")).not.toBeInTheDocument()
    await user.click(await screen.findByRole("button", { name: "Coffee" }))
    await user.type(screen.getByLabelText("Product categories"), "Gifts, small{Enter}")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.fieldDefinitions.update")[0]?.input).toMatchObject({
        id: "fld_2",
        patch: { rules: { filter: true, categories: ["Coffee", "Gifts, small"] } },
      }),
    )
  })

  it("moves a field and asks before deleting", async () => {
    const api = open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "Move Care up" }))
    await waitFor(() =>
      expect(api.callsTo("admin.fieldDefinitions.order")[0]?.input).toEqual({
        entity: "product",
        ids: ["fld_2", "fld_1"],
      }),
    )
    await user.click(screen.getByRole("link", { name: "Material" }))
    await user.click(await screen.findByRole("button", { name: "Delete Material" }))
    expect(api.callsTo("admin.fieldDefinitions.delete")).toHaveLength(0)
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }),
    )
    await waitFor(() =>
      expect(api.callsTo("admin.fieldDefinitions.delete")[0]?.input).toEqual({ id: "fld_1" }),
    )
  })

  it("only shows them without the write permission", async () => {
    open(["settings:read"])
    expect(await screen.findByText("Material")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "New field" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("link", { name: "Material" }))
    expect(await screen.findByLabelText("Name")).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
  })
})
