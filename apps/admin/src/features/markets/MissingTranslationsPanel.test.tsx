import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const market = {
  id: "mkt_de",
  name: "Germany",
  currency: "EUR",
  lang: "de",
  enabled: true,
  position: 0,
  pricedVariantCount: 0,
}

describe("MissingTranslationsPanel", () => {
  it("links missing products, collections and pages to their edit screens", async () => {
    mockApi({
      "admin.me": me(["settings:read"]),
      "admin.markets.list": () => [market],
      "admin.markets.missingTranslations": () => ({
        marketId: "mkt_de",
        lang: "de",
        products: { count: 1, items: [{ publicId: "prd_1", name: "Aurora Mug" }] },
        collections: { count: 1, items: [{ publicId: "col_1", name: "" }] },
        pages: { count: 1, items: [{ publicId: "pag_1", name: "About" }] },
      }),
    })
    const user = userEvent.setup()
    renderApp("/settings/markets?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Missing translations" }))

    expect(await screen.findByRole("link", { name: "Aurora Mug" })).toHaveAttribute(
      "href",
      expect.stringContaining("/products/prd_1"),
    )
    expect(screen.getByRole("link", { name: "col_1" })).toHaveAttribute(
      "href",
      expect.stringContaining("/collections/col_1"),
    )
    expect(screen.getByRole("link", { name: "About" })).toHaveAttribute(
      "href",
      expect.stringContaining("/pages/pag_1"),
    )
  })
})
