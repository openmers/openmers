import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { PRODUCTS_PAGE_SIZE } from "./ProductsPage"

afterEach(() => vi.unstubAllGlobals())

const product = (n: number) => ({
  publicId: `prod_${n}`,
  version: 1,
  status: n === 99 ? "archived" : "active",
  createdAt: 0,
  updatedAt: 1_700_000_000_000,
  name: `Product ${n}`,
  slug: `product-${n}`,
})

function list(input: unknown) {
  const { cursor } = input as { cursor?: string }
  if (cursor === "c2") return { items: [product(99)], nextCursor: null }
  const items = Array.from({ length: PRODUCTS_PAGE_SIZE }, (_, i) => product(i + 1))
  return { items, nextCursor: "c2" }
}

describe("ProductsPage", () => {
  it("renders rows and requests the next page with the returned cursor", async () => {
    const api = mockApi({ "admin.me": me(["products:read"]), "admin.products.list": list })
    const user = userEvent.setup()
    renderApp("/products?embedded=1")

    expect(await screen.findByRole("cell", { name: "Product 1" })).toBeInTheDocument()
    expect(api.callsTo("admin.products.list")[0]?.input).toEqual({ limit: PRODUCTS_PAGE_SIZE })

    await user.click(screen.getByRole("button", { name: "Next" }))

    expect(await screen.findByRole("cell", { name: "Product 99" })).toBeInTheDocument()
    expect(api.callsTo("admin.products.list")[1]?.input).toEqual({
      cursor: "c2",
      limit: PRODUCTS_PAGE_SIZE,
    })
  })

  it("shows a status badge and filters by status from the first page", async () => {
    const api = mockApi({ "admin.me": me(["products:read"]), "admin.products.list": list })
    const user = userEvent.setup()
    renderApp("/products?embedded=1")

    expect(await screen.findByRole("cell", { name: "Product 1" })).toBeInTheDocument()
    expect(screen.getAllByText("Active").length).toBeGreaterThan(0)
    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(await screen.findByText("Archived")).toBeInTheDocument()

    await user.click(screen.getByRole("combobox", { name: "Status filter" }))
    await user.click(await screen.findByRole("option", { name: "Draft" }))

    await waitFor(() =>
      expect(api.callsTo("admin.products.list").at(-1)?.input).toEqual({
        limit: PRODUCTS_PAGE_SIZE,
        status: "draft",
      }),
    )
  })

  it("renders a thumbnail image or a placeholder box in the image column", async () => {
    mockApi({
      "admin.me": me(["products:read"]),
      "admin.products.list": () => ({
        items: [{ ...product(1), thumbnailUrl: "https://cdn.test/p1.jpg" }, product(2)],
        nextCursor: null,
      }),
    })
    renderApp("/products?embedded=1")

    const firstRow = (await screen.findByRole("cell", { name: "Product 1" })).closest("tr")
    const img = firstRow?.querySelector("img")
    expect(img).toHaveAttribute("src", "https://cdn.test/p1.jpg")
    expect(img).toHaveAttribute("alt", "")
    expect(img).toHaveAttribute("loading", "lazy")
    expect(img).toHaveClass("object-cover")
    expect(firstRow?.querySelector("div.size-10.rounded-md")).not.toBeNull()

    const secondRow = (await screen.findByRole("cell", { name: "Product 2" })).closest("tr")
    expect(secondRow?.querySelector("img")).toBeNull()
    expect(secondRow?.querySelector("div.size-10.rounded-md")).not.toBeNull()
  })

  it("shows a No price badge only for products with an unpriced variant", async () => {
    mockApi({
      "admin.me": me(["products:read"]),
      "admin.products.list": () => ({
        items: [
          {
            ...product(1),
            price: { min: 1000, max: 2500, currency: "USD" },
            variantCount: 3,
            available: 7,
          },
          { ...product(2), hasUnpricedVariant: true },
        ],
        nextCursor: null,
      }),
    })
    renderApp("/products?embedded=1")

    expect(await screen.findByRole("cell", { name: "Product 1" })).toBeInTheDocument()
    expect(screen.getAllByText("No price")).toHaveLength(1)
    expect(screen.getByRole("cell", { name: "$10.00 – $25.00" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "7 in stock for 3 variants" })).toBeInTheDocument()
  })

  it("disables Next on a full last page when the API returns no cursor", async () => {
    const full = Array.from({ length: PRODUCTS_PAGE_SIZE }, (_, i) => product(i + 1))
    mockApi({
      "admin.me": me(["products:read"]),
      "admin.products.list": () => ({ items: full, nextCursor: null }),
    })
    renderApp("/products?embedded=1")

    expect(await screen.findByRole("cell", { name: "Product 1" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()
  })

  it("shows the mapped message when the API refuses", async () => {
    mockApi({
      "admin.me": me(["products:read"]),
      "admin.products.list": () => {
        throw new ApiFail("FORBIDDEN", 403)
      },
    })
    renderApp("/products?embedded=1")

    await waitFor(() =>
      expect(screen.getByText("You do not have permission for this action.")).toBeInTheDocument(),
    )
  })

  it("sends the typed search term once, debounced", async () => {
    const api = mockApi({ "admin.me": me(["products:read"]), "admin.products.list": list })
    renderApp("/products?embedded=1")
    // No delay between keys: on a loaded machine a slow keystroke would outlast the debounce.
    const user = userEvent.setup({ delay: null })
    await user.type(await screen.findByPlaceholderText("Search name or SKU"), "tsh-1")
    await waitFor(() =>
      expect(api.callsTo("admin.products.list").at(-1)?.input).toEqual({
        limit: PRODUCTS_PAGE_SIZE,
        q: "tsh-1",
      }),
    )
    const qs = api.callsTo("admin.products.list").map((c) => (c.input as { q?: string }).q)
    expect(qs.filter((q) => q !== undefined)).toEqual(["tsh-1"])
  })

  it("hides row selection without products:delete", async () => {
    mockApi({ "admin.me": me(["products:read"]), "admin.products.list": list })
    renderApp("/products?embedded=1")
    expect(await screen.findByRole("cell", { name: "Product 1" })).toBeInTheDocument()
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0)
    expect(screen.queryByRole("button", { name: /^Delete/ })).not.toBeInTheDocument()
  })

  it("bulk deletes the selected rows after confirming and reports failures", async () => {
    const api = mockApi({
      "admin.me": me(["products:read", "products:delete"]),
      "admin.products.list": list,
      "admin.products.deleteMany": () => [
        { ok: true, index: 0, value: { ok: true, publicId: "prod_1", version: 2 } },
        { ok: false, index: 1, code: "CONFLICT" },
      ],
    })
    const user = userEvent.setup()
    renderApp("/products?embedded=1")
    expect(await screen.findByRole("cell", { name: "Product 1" })).toBeInTheDocument()

    const boxes = screen.getAllByRole("checkbox")
    await user.click(boxes[1] as HTMLElement)
    await user.click(boxes[2] as HTMLElement)
    await user.click(screen.getByRole("button", { name: "Delete (2)" }))
    await user.click(await screen.findByRole("button", { name: "Delete" }))

    await waitFor(() =>
      expect(api.callsTo("admin.products.deleteMany")[0]?.input).toEqual({
        items: [
          { publicId: "prod_1", version: 1 },
          { publicId: "prod_2", version: 1 },
        ],
      }),
    )
    expect(
      await screen.findByText("1 product could not be deleted. Try again."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled()
  })

  it("changes the selected products together", async () => {
    const api = mockApi({
      "admin.me": me(["products:read", "products:write"]),
      "admin.products.list": list,
      "admin.products.updateMany": () => [
        { ok: true, index: 0, value: { ok: true, publicId: "prod_1", version: 2 } },
      ],
    })
    const user = userEvent.setup()
    renderApp("/products?embedded=1")
    await screen.findByRole("cell", { name: "Product 1" })
    await user.click(screen.getAllByRole("checkbox", { name: "Select row" })[0] as HTMLElement)
    await user.click(screen.getByRole("button", { name: "Edit (1)" }))
    await user.type(await screen.findByLabelText("Add tags"), "summer, sale")
    await user.click(screen.getByRole("combobox", { name: "Status" }))
    await user.click(await screen.findByRole("option", { name: "Draft" }))
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.products.updateMany")[0]?.input).toEqual({
        items: [{ publicId: "prod_1", version: 1 }],
        patch: { status: "draft", addTags: ["summer", "sale"] },
      }),
    )
  })
})
