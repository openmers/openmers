import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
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
  await user.click(await screen.findByRole("checkbox", { name: "Select b.jpg" }))
  await user.click(screen.getByRole("button", { name: "Make it the cover" }))
  await waitFor(() => expect(ids).toEqual(["b", "a"]))
  const remove = async (name: string) => {
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: `Select ${name}` })).toBeEnabled(),
    )
    await user.click(screen.getByRole("checkbox", { name: `Select ${name}` }))
    await user.click(screen.getByRole("button", { name: "Remove" }))
  }
  await remove("b.jpg")
  await waitFor(() => expect(screen.queryByRole("checkbox", { name: "Select b.jpg" })).toBeNull())
  expect(api.callsTo("admin.products.media.set").at(-1)?.input).toEqual({
    publicId: "prod_1",
    mediaIds: ["a"],
  })

  await user.click(screen.getByRole("combobox", { name: "Images shown for" }))
  await user.click(await screen.findByRole("option", { name: "Color: Red" }))
  await remove("a.jpg")
  await waitFor(() =>
    expect(api.callsTo("admin.products.media.set").at(-1)?.input).toEqual({
      publicId: "prod_1",
      optionValue: { option: "color", value: "red" },
      mediaIds: [],
    }),
  )
  expect(
    await screen.findByText("No images of its own, so the images of all variants are shown."),
  ).toBeInTheDocument()
})

it("sends the files of a new product once it is there, in their order", async () => {
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL() {} }),
  )
  const api = mockApi({
    "admin.me": me(["products:read", "products:write", "media:read", "media:write"]),
    "admin.products.create": () => ({ ok: true, publicId: "prod_1", version: 0 }),
    "admin.media.list": () => ({ items: [image("lib")], nextCursor: null }),
    "admin.media.create": () => ({ id: "new", uploadUrl: "/put", headers: {} }),
    ".put": () => ({}),
    "admin.media.confirm": () => ({ status: "ready" }),
    "admin.products.media.set": () => ({ publicId: "prod_1", images: [] }),
  })
  const { container } = renderApp("/products/new?embedded=1")
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText("Title"), "Mug")
  const input = () => container.querySelector("input[type=file][multiple]") as HTMLInputElement
  await user.upload(input(), new File(["x"], "x.png", { type: "image/png" }))
  await user.click(screen.getByRole("button", { name: "Media library" }))
  await user.click(await screen.findByRole("button", { name: "lib.jpg" }))
  await user.keyboard("{Escape}")
  expect(api.callsTo("admin.media.create")).toHaveLength(0)
  await user.click(screen.getByRole("button", { name: "Create" }))
  await waitFor(() =>
    expect(api.callsTo("admin.products.media.set")[0]?.input).toEqual({
      publicId: "prod_1",
      mediaIds: ["new", "lib"],
    }),
  )
})
