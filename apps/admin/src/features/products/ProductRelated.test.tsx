import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import type { ComponentProps, ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { mockApi } from "../../test/http"
import { ProductRelated } from "./ProductRelated"

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    ...rest
  }: {
    to: string
    params?: Record<string, string>
    children?: ReactNode
  } & ComponentProps<"a">) => (
    <a href={to.replace("$productId", params?.productId ?? "")} {...rest} />
  ),
}))

afterEach(() => vi.unstubAllGlobals())

function renderRelated() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <ProductRelated productId="prod_1" canWrite={false} />
    </QueryClientProvider>,
  )
}

describe("ProductRelated", () => {
  it("shows a skeleton while loading and links the product name, not the raw id", async () => {
    let resolveProduct: (value: unknown) => void = () => {}
    const product = new Promise((resolve) => {
      resolveProduct = resolve
    })
    const api = mockApi({
      "admin.products.related.get": () => ({ relatedProductIds: ["prod_2"] }),
      "admin.products.list": () => ({ items: [] }),
      "admin.products.get": () => product,
    })
    renderRelated()

    await waitFor(() => expect(api.callsTo("admin.products.get")).toHaveLength(1))
    expect(document.querySelector(".animate-pulse")).not.toBeNull()
    expect(screen.queryByRole("link")).toBeNull()

    resolveProduct({
      publicId: "prod_2",
      translations: [{ lang: "en", name: "Widget", slug: "widget" }],
    })

    const link = await screen.findByRole("link", { name: "Widget" })
    expect(link).toHaveAttribute("href", "/products/prod_2")
    expect(screen.queryByText("prod_2")).toBeNull()
  })
})
