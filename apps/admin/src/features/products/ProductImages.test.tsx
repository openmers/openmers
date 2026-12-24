import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { ProductImages } from "./ProductImages"

afterEach(() => vi.unstubAllGlobals())

const image = (id: string) => ({
  id,
  fileName: `${id}.jpg`,
  image: { url: `/storage/${id}.jpg`, width: null, height: null, srcset: null },
})

it("reorders and removes images, saving the whole list each time", async () => {
  let ids = ["a", "b"]
  const api = mockApi({
    "admin.me": me(["products:read", "products:write", "media:read", "media:write"]),
    "admin.media.list": () => ({ items: [], nextCursor: null }),
    "admin.products.media.get": () => ({ publicId: "prod_1", images: ids.map(image) }),
    "admin.products.media.set": (input) => {
      ids = (input as { mediaIds: string[] }).mediaIds
      return { publicId: "prod_1", images: ids.map(image) }
    },
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ProductImages
        productId="prod_1"
        options={[
          {
            code: "color",
            name: "Color",
            position: 0,
            values: [{ code: "red", name: "Red", position: 0 }],
          },
        ]}
      />
    </QueryClientProvider>,
  )
  const user = userEvent.setup()
  expect(await screen.findByLabelText("Upload images or videos")).toBeEnabled()
  await user.click(await screen.findByRole("button", { name: "Move b.jpg forward" }))
  await waitFor(() => expect(ids).toEqual(["b", "a"]))
  await waitFor(() => expect(screen.getByRole("button", { name: "Remove b.jpg" })).toBeEnabled())
  await user.click(screen.getByRole("button", { name: "Remove b.jpg" }))
  await waitFor(() => expect(screen.queryByAltText("b.jpg")).toBeNull())
  expect(api.callsTo("admin.products.media.set").at(-1)?.input).toEqual({
    publicId: "prod_1",
    mediaIds: ["a"],
  })

  await user.click(screen.getByRole("combobox", { name: "Images shown for" }))
  await user.click(await screen.findByRole("option", { name: "Color: Red" }))
  await user.click(await screen.findByRole("button", { name: "Remove a.jpg" }))
  await waitFor(() =>
    expect(api.callsTo("admin.products.media.set").at(-1)?.input).toEqual({
      publicId: "prod_1",
      optionValue: { option: "color", value: "red" },
      mediaIds: [],
    }),
  )
})
