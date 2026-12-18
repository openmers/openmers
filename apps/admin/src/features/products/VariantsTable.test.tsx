import { screen } from "@testing-library/react"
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

  it("disables the variant controls while tax categories load", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.products.get": () => product,
      "admin.tax.categories.list": () => new Promise(() => {}),
    })
    renderApp("/products/prod_1?embedded=1")

    expect(await screen.findByRole("button", { name: "Add variant" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Edit TS-S" })).toBeDisabled()
  })
})
