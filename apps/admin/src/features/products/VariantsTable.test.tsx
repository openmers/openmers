import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const variant = {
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
  facetValues: [],
  channels: [],
}

const product = {
  publicId: "prod_1",
  version: 1,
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
    {
      lang: "en",
      name: "T-shirt",
      slug: "tshirt",
      description: null,
      seoTitle: null,
      seoDescription: null,
    },
  ],
  options: [],
  variants: [variant],
  facetValues: [],
  channels: [],
}

const WRITE = ["products:read", "products:write"]

describe("VariantsTable tax categories", () => {
  it("shows an alert when the tax categories query fails", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.products.get": () => product,
      "admin.tax.categories.list": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/products/prod_1?embedded=1")

    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
  })

  it("does not add variants while tax categories load", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.products.get": () => product,
      "admin.tax.categories.list": () => new Promise(() => {}),
    })
    renderApp("/products/prod_1?embedded=1")

    expect(await screen.findByRole("button", { name: "Add variant" })).toBeDisabled()
  })
})

describe("EditOptionsDialog", () => {
  it("adds an option, then saves the product form against the new version", async () => {
    let current: unknown = product
    const api = mockApi({
      "admin.me": me(WRITE),
      "admin.products.get": () => current,
      "admin.products.setOptions": () => {
        current = { ...product, version: 2 }
        return { ok: true, publicId: "prod_1", version: 2, created: 1 }
      },
      "admin.products.update": () => ({ ok: true, publicId: "prod_1", version: 3 }),
      "admin.tax.categories.list": () => ({ items: [{ code: "standard", name: "Standard" }] }),
    })
    const user = userEvent.setup()
    renderApp("/products/prod_1?embedded=1")

    await user.click(await screen.findByRole("button", { name: "Edit options" }))
    await user.click(screen.getByRole("button", { name: "Add option" }))
    await user.type(screen.getByLabelText("Option name"), "Size")
    await user.click(screen.getByRole("button", { name: "Save options" }))
    expect(screen.getByRole("alert")).toHaveTextContent("at least one value")
    await user.type(screen.getByLabelText("Values, separated by commas"), "S, M")
    await user.click(screen.getByRole("button", { name: "Save options" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(api.callsTo("admin.products.setOptions")[0]?.input).toMatchObject({
      version: 1,
      createMissing: true,
      options: [{ code: "size", name: "Size", values: [{ code: "s" }, { code: "m" }] }],
    })

    await waitFor(() => expect(api.callsTo("admin.products.get").length).toBeGreaterThan(1))
    await user.click(await screen.findByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.products.update")[0]?.input).toMatchObject({ version: 2 }),
    )
  })
})
