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

    await user.type(await screen.findByLabelText("Name (en)"), "Red products")
    await user.click(screen.getByRole("combobox", { name: "Membership" }))
    await user.click(
      await screen.findByRole("option", {
        name: "Automatic (rule-based): products with all selected values",
      }),
    )
    await user.click(await screen.findByRole("checkbox", { name: "Red" }))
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

  it("keeps a new collection manual by default", async () => {
    const api = mockApi(handlers())
    const user = userEvent.setup()
    renderApp("/collections/new?embedded=1")

    await user.type(await screen.findByLabelText("Name (en)"), "Manual products")
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() =>
      expect(api.callsTo("admin.collections.create")[0]?.input).toMatchObject({
        rule: null,
      }),
    )
  })
})
