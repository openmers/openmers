import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const product = (version: number) => ({
  publicId: "prod_1",
  version,
  status: "draft",
  tags: [],
  personalization: null,
  customFields: null,
  translations: [
    {
      lang: "en",
      name: "Mug",
      slug: "mug",
      description: null,
      seoTitle: null,
      seoDescription: null,
    },
  ],
  options: [],
  variants: [],
  facetValues: [],
  channels: [],
})

it("saves over a version raised by another part of the page, keeping the typed text", async () => {
  let version = 3
  const api = mockApi({
    "admin.me": me(["products:read", "products:write"]),
    "admin.products.get": () => product(version),
    "admin.products.update": () => ({ ok: true, publicId: "prod_1", version: 6 }),
  })
  const { router } = renderApp("/products/prod_1?embedded=1")
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText("Title"), " XL")

  version = 5
  await act(() => router.options.context.queryClient.refetchQueries())
  expect(screen.getByLabelText("Title")).toHaveValue("Mug XL")
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(api.callsTo("admin.products.update")[0]?.input).toMatchObject({ version: 5 }),
  )
})
