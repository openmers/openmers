import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../test/http"
import { renderApp } from "../test/renderApp"

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe("ListViews", () => {
  it("saves the filters in use, applies a saved view and hides columns", async () => {
    const api = mockApi({
      "admin.me": me(["products:read"]),
      "admin.products.list": () => ({
        items: [
          {
            publicId: "prod_1",
            version: 0,
            name: "Mug",
            slug: "mug",
            status: "active",
            updatedAt: 1,
          },
        ],
        nextCursor: null,
      }),
      "admin.products.labels": () => ({ vendors: ["Acme"], types: [], tags: [] }),
      "admin.savedViews.list": () => ({
        items: [
          {
            id: "viw_1",
            name: "Acme drafts",
            filters: { status: "draft", vendor: "Acme" },
            hidden: ["slug"],
          },
        ],
      }),
      "admin.savedViews.create": () => ({ id: "viw_2" }),
    })
    const user = userEvent.setup()
    renderApp("/products?embedded=1")
    expect(await screen.findByRole("columnheader", { name: "Slug" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "View" }))
    await user.click(await screen.findByRole("button", { name: "Acme drafts" }))
    await waitFor(() =>
      expect(api.callsTo("admin.products.list").at(-1)?.input).toEqual({
        limit: 20,
        status: "draft",
        vendor: "Acme",
      }),
    )
    expect(screen.queryByRole("columnheader", { name: "Slug" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "View" }))
    await user.click(await screen.findByLabelText("Slug"))
    await user.type(screen.getByPlaceholderText("Name"), "Mine")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.savedViews.create")[0]?.input).toEqual({
        screen: "products",
        name: "Mine",
        filters: { status: "draft", vendor: "Acme" },
        hidden: [],
      }),
    )
  })
})
