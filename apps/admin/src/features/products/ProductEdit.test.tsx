import { toast } from "@openmers/ui"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  // Toasts live in a module-level store; a leftover one would satisfy the next test's assertion.
  toast.dismiss()
})

const product = (version: number, name = "T-shirt") => ({
  publicId: "prod_1",
  version,
  status: "draft",
  robots: null,
  vendor: null,
  productType: null,
  googleCategory: null,
  tags: [],
  personalization: null,
  withdrawalExemptKind: null,
  customFields: null,
  metadata: null,
  privateMetadata: null,
  createdAt: 0,
  updatedAt: 0,
  translations: [
    { lang: "en", name, slug: "tshirt", description: null, seoTitle: null, seoDescription: null },
    {
      lang: "tr",
      name: "Tişört",
      slug: "tisort",
      description: null,
      seoTitle: null,
      seoDescription: null,
    },
  ],
  options: [],
  variants: [
    {
      publicId: "var_1",
      sku: "TS-S",
      barcode: null,
      taxCategoryCode: "standard",
      weight: null,
      length: null,
      width: null,
      height: null,
      trackInventory: true,
      allowBackorder: false,
      backorderFloor: null,
      minOrderQty: null,
      orderMultiple: null,
      fulfillmentType: "physical",
      leadTimeDays: null,
      cost: null,
      costCurrency: null,
      originCountry: null,
      hsCode: null,
      unitMeasure: null,
      version: 0,
      optionValues: [],
      channels: [],
    },
  ],
  facetValues: [],
  channels: [],
})

const WRITE = ["products:read", "products:write"]

async function openEditor(
  permissions: string[],
  handlers: Record<string, (i: unknown) => unknown>,
) {
  const api = mockApi({
    "admin.me": me(permissions),
    "admin.products.get": () => product(3),
    ...handlers,
  })
  renderApp("/products/prod_1?embedded=1")
  const title = await screen.findByLabelText("Title")
  return { api, title, user: userEvent.setup() }
}

describe("ProductEdit", () => {
  it("renders the edit form inside the centered PageContainer wrapper", async () => {
    const { title } = await openEditor(WRITE, {})
    expect(title.closest("[data-columns]")).not.toBeNull()
    expect(title.closest(".mx-auto")).not.toBeNull()
  })

  it("limits translation fields to the contract lengths", async () => {
    const { title, user } = await openEditor(WRITE, {})
    expect(title).toHaveAttribute("maxLength", "300")
    await user.click(screen.getByRole("button", { name: "Edit search engine listing" }))
    expect(screen.getByLabelText("Address ending (slug)")).toHaveAttribute("maxLength", "200")
    expect(screen.getByLabelText("Page title")).toHaveAttribute("maxLength", "200")
    expect(screen.getByLabelText("Meta description")).toHaveAttribute("maxLength", "500")
  })

  it("saves with the loaded version and shows a success toast", async () => {
    const ok = () => ({ ok: true, publicId: "prod_1", version: 4 })
    const { api, title, user } = await openEditor(WRITE, { "admin.products.update": ok })
    expect(screen.getByRole("heading", { name: "TS-S" })).toBeInTheDocument()

    await user.clear(title)
    await user.type(title, "Shirt")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Product saved")).toBeInTheDocument()
    expect(api.callsTo("admin.products.update")[0]?.input).toMatchObject({
      publicId: "prod_1",
      version: 3,
      translations: [
        { lang: "en", name: "Shirt", slug: "" },
        { lang: "tr", name: "Tişört", slug: "tisort" },
      ],
    })
  })

  it("sends the chosen status in the update patch", async () => {
    const ok = () => ({ ok: true, publicId: "prod_1", version: 4 })
    const { api, user } = await openEditor(WRITE, { "admin.products.update": ok })

    await user.click(screen.getByRole("combobox", { name: "Status" }))
    await user.click(await screen.findByRole("option", { name: "Active" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Product saved")).toBeInTheDocument()
    expect(api.callsTo("admin.products.update")[0]?.input).toMatchObject({
      patch: { status: "active" },
    })
  })

  it("shows the contract's validation error inline and does not call the API", async () => {
    const { api, title, user } = await openEditor(WRITE, {})

    await user.clear(title)
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(title).toHaveAttribute("aria-invalid", "true")
    expect(title).toHaveAccessibleDescription(/.+/)
    expect(api.callsTo("admin.products.update")).toHaveLength(0)
  })

  it("on a version conflict shows both values and overwrites with the server version", async () => {
    let calls = 0
    let current = product(3)
    const update = () => {
      calls += 1
      if (calls === 1) {
        current = product(5, "Server name")
        throw new ApiFail("CONFLICT", 409)
      }
      return { ok: true, publicId: "prod_1", version: 6 }
    }
    const { api, title, user } = await openEditor(WRITE, {
      "admin.products.get": () => current,
      "admin.products.update": update,
    })

    await user.clear(title)
    await user.type(title, "My name")
    await user.click(screen.getByRole("button", { name: "Save" }))

    const diff = await screen.findByRole("table", { name: "Conflicting fields" })
    expect(diff).toHaveTextContent("My name")
    expect(diff).toHaveTextContent("Server name")

    await user.click(screen.getByRole("button", { name: "Overwrite" }))

    expect(await screen.findByText("Product saved")).toBeInTheDocument()
    expect(api.callsTo("admin.products.update")[1]?.input).toMatchObject({
      version: 5,
      translations: expect.arrayContaining([expect.objectContaining({ name: "My name" })]),
    })
  })

  it("reload on a conflict takes the server values", async () => {
    let current = product(3)
    const update = () => {
      current = product(5, "Server name")
      throw new ApiFail("CONFLICT", 409)
    }
    const { title, user } = await openEditor(WRITE, {
      "admin.products.get": () => current,
      "admin.products.update": update,
    })

    await user.type(title, " edited")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await user.click(await screen.findByRole("button", { name: "Reload" }))

    expect(title).toHaveValue("Server name")
    expect(screen.queryByRole("table", { name: "Conflicting fields" })).not.toBeInTheDocument()
  })

  it("hides save and disables fields without products:write", async () => {
    const { title } = await openEditor(["products:read"], {})

    expect(title).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
  })
})

describe("ProductCreate", () => {
  it("creates the product and redirects to its edit page", async () => {
    let created = false
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.products.create": () => {
        created = true
        return { ok: true, publicId: "prod_1", version: 0 }
      },
      "admin.products.get": () => product(0, "Mug"),
      "admin.tax.categories.list": () => ({
        items: [
          { code: "standard", name: "Standard", rates: [] },
          { code: "reduced", name: "Reduced", rates: [] },
        ],
      }),
    })
    const user = userEvent.setup()
    const { router } = renderApp("/products/new?embedded=1")

    await user.type(await screen.findByLabelText("Title"), "Mug")
    const listing = within(screen.getByRole("region", { name: "Search engine listing" }))
    expect(listing.getByText(/ › products › mug$/)).toBeInTheDocument()
    await user.click(listing.getByRole("button", { name: "Edit search engine listing" }))
    expect(listing.getByLabelText("Address ending (slug)")).toHaveValue("mug")
    await user.click(screen.getByRole("button", { name: "SKU" }))
    await user.type(screen.getByLabelText("SKU", { selector: "input" }), "MUG-1{Enter}")
    await user.click(screen.getByRole("combobox", { name: "Tax category" }))
    await user.click(await screen.findByRole("option", { name: "Reduced" }))
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/products/prod_1"))
    // In-app navigation keeps the embedded flag, so the screen stays inside the host's Admin tab.
    expect(router.state.location.search).toEqual({ embedded: 1 })
    expect(created).toBe(true)
    expect(api.callsTo("admin.products.create")[0]?.input).toMatchObject({
      translations: [{ lang: "en", name: "Mug" }],
      variants: [{ sku: "MUG-1", taxCategoryCode: "reduced" }],
    })
  })
})
