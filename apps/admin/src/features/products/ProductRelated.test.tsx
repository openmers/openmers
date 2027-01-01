import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { mockApi } from "../../test/http"
import { ProductRelated } from "./ProductRelated"
import { PageSavesContext, runPageSaves } from "./pageSaves"

afterEach(() => vi.unstubAllGlobals())

it("keeps a picked product when the page is read again and writes it with the page", async () => {
  const api = mockApi({
    "admin.products.related.get": () => ({ relatedProductIds: [] }),
    "admin.products.related.set": (input: unknown) => input,
    "admin.products.list": () => ({
      items: [
        { publicId: "prod_1", name: "Itself", slug: "itself" },
        { publicId: "prod_2", name: "Widget", slug: "widget" },
      ],
    }),
  })
  const saves = new Map()
  const user = userEvent.setup()
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <PageSavesContext value={saves}>
        <ProductRelated productId="prod_1" canWrite />
      </PageSavesContext>
    </QueryClientProvider>,
  )
  const search = screen.getByRole("combobox")
  await waitFor(() => expect(search).toBeEnabled())
  await user.click(search)
  await user.click(await screen.findByRole("option", { name: "Widget" }))
  expect(screen.queryByText("Itself")).toBeNull()
  await queryClient.refetchQueries()
  expect(screen.getByText("Widget")).toBeVisible()
  expect(api.callsTo("admin.products.related.set")).toHaveLength(0)

  expect(await act(() => runPageSaves(saves))).toBe(true)
  expect(api.callsTo("admin.products.related.set")[0]?.input).toMatchObject({
    relatedProductIds: ["prod_2"],
  })
  // nothing is left to write
  await act(() => runPageSaves(saves))
  expect(api.callsTo("admin.products.related.set")).toHaveLength(1)
})
