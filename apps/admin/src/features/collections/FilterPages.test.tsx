import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const value = (code: string, name: string, productCount: number) => ({
  facetCode: "fuel",
  facetName: "Fuel",
  code,
  names: { en: name },
  productCount,
  page: null as { publicId: string; name: string } | null,
})

it("lists the filters with their products and makes a page of one", async () => {
  let made = false
  const api = mockApi({
    "admin.me": me(["products:read", "products:write"]),
    "admin.collections.get": () => ({
      publicId: "col_1",
      translations: [{ lang: "en", name: "stoves", slug: "stoves" }],
    }),
    "admin.collections.filterPages": () => ({
      canAdd: true,
      items: [
        { ...value("wood", "Wood", 12), page: made ? { publicId: "col_2", name: "Wood" } : null },
        value("gas", "Gas", 1),
      ],
    }),
    "admin.collections.create": () => {
      made = true
      return { ok: true, publicId: "col_2", version: 0 }
    },
  })
  const user = userEvent.setup()
  renderApp("/collections/col_1/filter-pages")
  expect(await screen.findByText("12 products")).toBeInTheDocument()
  // Only the one with a single product is warned about.
  expect(screen.getAllByText("Few products")).toHaveLength(1)
  expect(screen.getByLabelText("Name of the page for Wood")).toHaveValue("Wood stoves")
  await user.click(screen.getAllByRole("button", { name: "Create page" })[0] as HTMLElement)
  expect(await screen.findByRole("link", { name: "Edit Wood" })).toHaveAttribute(
    "href",
    expect.stringContaining("/collections/col_2"),
  )
  expect(api.callsTo("admin.collections.create")[0]?.input).toEqual({
    parentId: "col_1",
    translations: [{ lang: "en", name: "Wood stoves" }],
    rule: { match: "all", values: [{ facetCode: "fuel", code: "wood" }] },
  })
})
