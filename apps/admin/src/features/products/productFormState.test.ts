import { describe, expect, it } from "vitest"
import {
  diffFields,
  emptyProduct,
  mergeLangs,
  type ProductDetail,
  toCreateInput,
  toUpdateInput,
  toValues,
} from "./productFormState"

const detail: ProductDetail = {
  publicId: "prod_1",
  version: 3,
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
      name: "Shirt",
      slug: "shirt",
      description: "<p>EN</p>",
      seoTitle: "EN SEO",
      seoDescription: null,
    },
    {
      lang: "tr",
      name: "Gömlek",
      slug: "gomlek",
      description: null,
      seoTitle: null,
      seoDescription: null,
    },
  ],
  options: [],
  variants: [],
  facetValues: [],
  channels: [],
}

describe("product form state", () => {
  it("merges offered languages and keeps every stored translation", () => {
    expect(mergeLangs([{ lang: "tr" }, { lang: "en" }], ["en", "de", "de"])).toEqual([
      "tr",
      "en",
      "de",
    ])
    const values = toValues(detail, ["en", "de"])
    expect(values.translations.map((item) => item.lang)).toEqual(["en", "tr", "de"])
    expect(values.translations[0]).toMatchObject({ name: "Shirt", slug: "shirt" })
    expect(values.translations[1]).toMatchObject({ name: "Gömlek", slug: "gomlek" })
    expect(values.translations[2]).toMatchObject({ name: "", slug: "" })
  })

  it("sends every translation on update without dropping untouched locales", () => {
    const values = toValues(detail)
    values.translations = values.translations.map((item, i) =>
      i === 0 ? { ...item, name: "Tee" } : item,
    )
    const input = toUpdateInput(detail, values)
    expect(input.translations).toEqual([
      {
        lang: "en",
        name: "Tee",
        slug: "shirt",
        description: "<p>EN</p>",
        seoTitle: "EN SEO",
        seoDescription: null,
      },
      {
        lang: "tr",
        name: "Gömlek",
        slug: "gomlek",
        description: null,
        seoTitle: null,
        seoDescription: null,
      },
    ])
  })

  it("sends every translation on create", () => {
    const values = emptyProduct(["en", "tr"])
    values.translations = values.translations.map((item, i) => ({
      ...item,
      name: i === 0 ? "Tee" : "Tişört",
    }))
    expect(toCreateInput(values).translations.map((item) => [item.lang, item.name])).toEqual([
      ["en", "Tee"],
      ["tr", "Tişört"],
    ])
  })

  it("reports translation differences per locale for the conflict view", () => {
    const mine = toValues(detail)
    const server = toValues(detail)
    mine.translations = mine.translations.map((item, i) =>
      i === 1 ? { ...item, name: "Gömlek 2" } : item,
    )
    expect(diffFields(mine, server)).toEqual([
      { key: "name-tr", label: "Title (tr)", mine: "Gömlek 2", server: "Gömlek" },
    ])
  })
})
