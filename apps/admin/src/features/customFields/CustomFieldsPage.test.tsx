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
    expect(screen.getByText("Hidden")).toBeInTheDocument()
  })

  it("creates a field with allowed values", async () => {
    const api = open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "New field" }))
    const dialog = await screen.findByRole("dialog")
    await user.type(within(dialog).getByLabelText("Name"), "Fabric")
    await user.type(within(dialog).getByLabelText("Allowed values, one per line"), "Cotton\nLinen")
    await user.click(within(dialog).getByRole("button", { name: "Save" }))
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
    await user.click(screen.getByRole("button", { name: "Delete Material" }))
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
    expect(screen.queryByRole("button", { name: "Edit Material" })).not.toBeInTheDocument()
  })
})
