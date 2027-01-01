import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const PERMISSIONS = ["products:read", "products:write", "channels:read"]

function handlers() {
  return {
    "admin.me": me(PERMISSIONS),
    "admin.channels.list": () => [
      {
        id: "chn_main",
        code: "main",
        defaultCurrency: "USD",
        defaultLang: "en",
        isDefault: true,
      },
    ],
    "admin.collections.list": () => ({ items: [], nextCursor: null }),
    "admin.facets.list": () => ({
      items: [{ code: "color", private: false, createdAt: 0, updatedAt: 0 }],
      nextCursor: null,
    }),
    "admin.facets.get": () => ({
      code: "color",
      private: false,
      translations: [{ lang: "en", name: "Color" }],
      channelIds: ["chn_main"],
      createdAt: 0,
      updatedAt: 0,
      values: [
        {
          code: "red",
          translations: [{ lang: "en", name: "Red" }],
          channelIds: ["chn_main"],
          createdAt: 0,
          updatedAt: 0,
        },
      ],
    }),
    "admin.collections.create": () => ({ ok: true, publicId: "col_new", version: 0 }),
  }
}

describe("CollectionCreate", () => {
  it("creates a rule-based collection from the create form", async () => {
    const api = mockApi(handlers())
    const user = userEvent.setup()
    renderApp("/collections/new?embedded=1")

    await user.type(await screen.findByLabelText("Name"), "Red products")
    await user.click(screen.getByRole("combobox", { name: "Membership" }))
    await user.click(
      await screen.findByRole("option", {
        name: "Automatic (rule-based): products that fit everything below",
      }),
    )
    await user.click(await screen.findByRole("button", { name: "Choose Color" }))
    await user.click(await screen.findByRole("checkbox", { name: "Red" }))
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() =>
      expect(api.callsTo("admin.collections.create")[0]?.input).toMatchObject({
        translations: [{ lang: "en", name: "Red products" }],
        rule: {
          match: "all",
          values: [{ facetCode: "color", code: "red" }],
        },
      }),
    )
  })

  it("compares one of the shop's own fields", async () => {
    const field = (key: string, name: string, type: string, rules: object) => ({
      id: `fld_${key}`,
      entity: "product",
      key,
      name,
      description: null,
      type,
      list: false,
      translated: false,
      rules,
      public: true,
      labels: {},
    })
    const api = mockApi({
      ...handlers(),
      "admin.fieldDefinitions.list": () => ({
        items: [
          field("fabric", "Fabric", "text", { choices: ["Linen", "Wool"], condition: true }),
          field("year", "Year", "integer", { condition: true }),
          field("shelf", "Shelf", "text", {}),
        ],
      }),
    })
    const user = userEvent.setup()
    const choose = async (combobox: string, option: string) => {
      await user.click(screen.getByRole("combobox", { name: combobox }))
      await user.click(await screen.findByRole("option", { name: option }))
    }
    renderApp("/collections/new?embedded=1")
    await user.type(await screen.findByLabelText("Name"), "Wool")
    await choose("Membership", "Automatic (rule-based): products that fit everything below")
    await user.click(screen.getByRole("button", { name: "Add condition" }))
    await user.click(screen.getByRole("combobox", { name: "Field of condition 1" }))
    expect(screen.queryByRole("option", { name: "Shelf" })).not.toBeInTheDocument()
    await user.click(await screen.findByRole("option", { name: "Fabric" }))
    await choose("Value of condition 1", "Wool")
    await user.click(screen.getByRole("button", { name: "Add condition" }))
    await choose("Field of condition 2", "Year")
    await choose("Comparison of condition 2", "is more than")
    await user.type(screen.getByLabelText("Value of condition 2"), "2020")
    await user.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() =>
      expect(api.callsTo("admin.collections.create")[0]?.input).toMatchObject({
        rule: {
          conditions: [
            { field: "product:fabric", op: "is", value: "Wool" },
            { field: "product:year", op: "more_than", value: "2020" },
          ],
        },
      }),
    )
  })

  it("keeps a new collection manual by default", async () => {
    const api = mockApi(handlers())
    const user = userEvent.setup()
    renderApp("/collections/new?embedded=1")

    await user.type(await screen.findByLabelText("Name"), "Manual products")
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() =>
      expect(api.callsTo("admin.collections.create")[0]?.input).toMatchObject({
        rule: null,
      }),
    )
  })
})
