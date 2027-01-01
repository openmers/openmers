import { toast } from "@openmers/ui"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

const WRITE = ["products:read", "products:write"]

const personalizationSample = {
  enabled: true,
  fields: [
    {
      key: "engraving",
      label: { en: "Engraving", tr: "Kazıma" },
      type: "text",
      required: true,
      maxLength: 120,
      multiline: false,
      pattern: "^[A-Z]+$",
      customizesGoods: true,
    },
  ],
  surcharge: [{ when: "engraving", percent: 10 }],
}

function product(personalization: unknown = null) {
  return {
    publicId: "prod_1",
    version: 3,
    status: "draft",
    robots: null,
    vendor: null,
    productType: null,
    googleCategory: null,
    tags: [],
    personalization,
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
  }
}

function openEditor(personalization: unknown, update: () => unknown) {
  const api = mockApi({
    "admin.me": me(WRITE),
    "admin.products.get": () => product(personalization),
    "admin.products.update": update,
  })
  renderApp("/products/prod_1?embedded=1")
  return api
}

const saved = () => ({ ok: true, publicId: "prod_1", version: 4 })

describe("product personalization", () => {
  it("edits fields and preserves server-only properties", async () => {
    const api = openEditor(personalizationSample, saved)
    const user = userEvent.setup()

    await user.click(await screen.findByRole("button", { name: "Edit Engraving" }))
    const maxLength = screen.getByLabelText("Max length")
    await user.clear(maxLength)
    await user.type(maxLength, "300")
    await user.click(screen.getByRole("button", { name: "Done" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Product saved")).toBeInTheDocument()
    expect(api.callsTo("admin.products.update")[0]?.input).toMatchObject({
      patch: {
        personalization: {
          enabled: true,
          surcharge: [{ when: "engraving", percent: 10 }],
          fields: [
            {
              key: "engraving",
              label: { en: "Engraving", tr: "Kazıma" },
              maxLength: 300,
              pattern: "^[A-Z]+$",
              customizesGoods: true,
            },
          ],
        },
      },
    })
  })

  it("adds a choice list once it has choices", async () => {
    const api = openEditor(null, saved)
    const user = userEvent.setup()

    await screen.findByLabelText("Title")
    await user.click(screen.getByLabelText("Enable personalization"))
    await user.click(screen.getByRole("button", { name: "Add field" }))
    await user.type(screen.getByLabelText("Label"), "Size")
    await user.click(screen.getByRole("combobox", { name: /^Type/ }))
    await user.click(screen.getAllByRole("option", { name: "Choice list" })[0] as HTMLElement)
    await user.click(screen.getByRole("button", { name: "Add" }))
    expect(screen.getByText(/at least one option/)).toBeInTheDocument()

    await user.type(screen.getByLabelText("Choice 1"), "Small{Enter}Medium")
    await user.click(screen.getByLabelText("Choice 2"))
    await user.click(screen.getByRole("button", { name: "Add" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Product saved")).toBeInTheDocument()
    expect(api.callsTo("admin.products.update")[0]?.input).toMatchObject({
      patch: {
        personalization: {
          enabled: true,
          fields: [{ key: "size", label: "Size", type: "select", options: ["Small", "Medium"] }],
        },
      },
    })
  })
})
