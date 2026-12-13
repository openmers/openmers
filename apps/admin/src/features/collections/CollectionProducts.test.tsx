import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { mockApi } from "../../test/http"
import { CollectionProducts, PRODUCT_PAGE_SIZE } from "./CollectionProducts"
import type { CollectionDetail } from "./collectionsForm"

afterEach(() => vi.unstubAllGlobals())

const product = (n: number) => ({
  publicId: `prod_${n}`,
  version: 0,
  status: "active",
  createdAt: 0,
  updatedAt: 0,
  name: `Product ${n}`,
  slug: `product-${n}`,
})

function list(input: unknown) {
  const { cursor, q } = input as { cursor?: string; q?: string }
  if (q === "shoe") return { items: [product(7)], nextCursor: null }
  if (cursor === "p2") return { items: [product(2)], nextCursor: null }
  return { items: [product(1)], nextCursor: "p2" }
}

function renderProducts(productPublicIds: string[]) {
  const onSaved = vi.fn()
  const collection = { publicId: "col_1", productPublicIds } as CollectionDetail
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <CollectionProducts collection={collection} canWrite onSaved={onSaved} />
    </QueryClientProvider>,
  )
  return { onSaved }
}

describe("CollectionProducts", () => {
  it("loads further pages past the first one", async () => {
    const api = mockApi({ "admin.products.list": list })
    const user = userEvent.setup()
    renderProducts([])

    expect(await screen.findByText("Product 1")).toBeInTheDocument()
    expect(api.callsTo("admin.products.list")[0]?.input).toEqual({ limit: PRODUCT_PAGE_SIZE })

    await user.click(screen.getByRole("button", { name: "Load more" }))
    expect(await screen.findByText("Product 2")).toBeInTheDocument()
    expect(api.callsTo("admin.products.list")[1]?.input).toEqual({
      cursor: "p2",
      limit: PRODUCT_PAGE_SIZE,
    })
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument()
  })

  it("searches on the server and adds without dropping members outside the results", async () => {
    const api = mockApi({
      "admin.products.list": list,
      "admin.collections.addProducts": () => ({
        ok: true,
        publicId: "col_1",
        productPublicIds: ["prod_7"],
      }),
    })
    const user = userEvent.setup()
    const { onSaved } = renderProducts(["prod_1"])
    await screen.findByRole("button", { name: "Remove" })

    await user.click(screen.getByLabelText("Search products"))
    await user.paste("shoe")
    await waitFor(() =>
      expect(api.callsTo("admin.products.list").at(-1)?.input).toEqual({
        limit: PRODUCT_PAGE_SIZE,
        q: "shoe",
      }),
    )
    await user.click(await screen.findByRole("button", { name: "Add" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(["prod_1", "prod_7"]))
    expect(api.callsTo("admin.collections.addProducts")[0]?.input).toEqual({
      publicId: "col_1",
      productPublicIds: ["prod_7"],
    })
    // The member found earlier keeps its name even though the search hides it.
    expect(screen.getByText("Product 1")).toBeInTheDocument()
  })

  it("moves a member one step with keyboard-reachable up and down buttons", async () => {
    const api = mockApi({
      "admin.products.list": list,
      "admin.collections.reorderProducts": () => ({
        ok: true,
        publicId: "col_1",
        productPublicIds: ["prod_2", "prod_1"],
      }),
    })
    const user = userEvent.setup()
    const { onSaved } = renderProducts(["prod_1", "prod_2"])

    expect(await screen.findByRole("button", { name: "Move Product 1 up" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Move prod_2 down" })).toBeDisabled()
    screen.getByRole("button", { name: "Move prod_2 up" }).focus()
    await user.keyboard("{Enter}")

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(["prod_2", "prod_1"]))
    expect(api.callsTo("admin.collections.reorderProducts")[0]?.input).toEqual({
      publicId: "col_1",
      productPublicId: "prod_2",
      position: 0,
    })
  })
})
