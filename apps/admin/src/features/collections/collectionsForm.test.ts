import { describe, expect, it } from "vitest"
import {
  buildCollectionCreate,
  buildCollectionUpdate,
  type CollectionDetail,
  type CollectionFormValues,
  emptyCollection,
  filterLabel,
  inheritedFilterGroups,
  ruleFromSelection,
  ruleSelection,
  toCollectionValues,
} from "./collectionsForm"

const detail: CollectionDetail = {
  publicId: "col_1",
  version: 2,
  parentId: null,
  position: 0,
  inheritFilters: true,
  inheritedFilters: [
    {
      publicId: "col_parent",
      name: "Parent",
      filters: [{ code: "inStock", args: {} }],
    },
  ],
  rule: null,
  robots: null,
  imageMediaId: null,
  imageUrl: null,
  defaultSort: "default",
  translations: [
    {
      lang: "en",
      name: "Summer",
      slug: "summer",
      description: null,
      seoTitle: null,
      seoDescription: null,
    },
    {
      lang: "tr",
      name: "Yaz",
      slug: "yaz",
      description: null,
      seoTitle: null,
      seoDescription: null,
    },
  ],
  channelIds: ["chn_main"],
  productPublicIds: ["prod_1"],
  createdAt: 0,
  updatedAt: 0,
}

describe("collections form", () => {
  it("maps a detail to values and validates create/update input", () => {
    const values = toCollectionValues(detail, ["en", "tr"])
    expect(values.translations.map((item) => item.lang)).toEqual(["en", "tr"])
    expect(values.translations[0]).toMatchObject({ name: "Summer", slug: "summer" })
    expect(values.inheritFilters).toBe(true)

    const empty = emptyCollection(["en"])
    const invalid = buildCollectionCreate(empty)
    expect(invalid.errors.form).toBeTruthy()

    const valid: CollectionFormValues = {
      ...empty,
      parentId: "",
      position: "3",
      translations: [
        {
          lang: "en",
          name: "Sale",
          slug: "sale",
          description: "",
          seoTitle: "",
          seoDescription: "",
        },
      ],
    }
    const created = buildCollectionCreate(valid)
    expect(created.errors).toEqual({})
    expect(created.input).toMatchObject({
      parentId: null,
      position: 3,
      inheritFilters: true,
      translations: [{ lang: "en", name: "Sale", slug: "sale" }],
    })

    const updated = buildCollectionUpdate(detail, values)
    expect(updated.errors).toEqual({})
    expect(updated.input).toMatchObject({ publicId: "col_1", version: 2, patch: {} })
    expect(updated.input.translations?.map((item) => item.slug)).toEqual(["summer", "yaz"])

    const toggled = buildCollectionUpdate(detail, { ...values, inheritFilters: false })
    expect(toggled.errors).toEqual({})
    expect(toggled.input.patch).toEqual({ inheritFilters: false })

    const look = { imageMediaId: "med_1", defaultSort: "newest" as const }
    const stored = { ...detail, ...look }
    expect(buildCollectionUpdate(detail, { ...values, ...look }).input.patch).toEqual(look)
    expect(buildCollectionUpdate(stored, values).input.patch).toEqual({
      imageMediaId: null,
      defaultSort: "default",
    })
  })

  it("sends a create rule and rejects a rule without values", () => {
    const valid: CollectionFormValues = {
      ...emptyCollection(["en"]),
      translations: [
        {
          lang: "en",
          name: "Red",
          slug: "red",
          description: "",
          seoTitle: "",
          seoDescription: "",
        },
      ],
    }
    const condition = { field: "tag" as const, op: "is" as const, value: "sale" }
    const values = [{ facetCode: "color", code: "red" }]
    const rule = { mode: "all" as const, values, conditions: [condition] }
    const created = buildCollectionCreate(valid, rule)
    expect(created.errors).toEqual({})
    expect(created.input.rule).toEqual({
      match: "all",
      values: [{ facetCode: "color", code: "red" }],
      conditions: [condition],
    })

    const manual = buildCollectionCreate(valid)
    expect(manual.errors).toEqual({})
    expect(manual.input.rule).toBeNull()

    const emptyRule = buildCollectionCreate(valid, { mode: "any", values: [], conditions: [] })
    expect(emptyRule.errors.form).toBeTruthy()

    expect(ruleSelection(null)).toEqual({ mode: "manual", values: [], conditions: [] })
    expect(ruleFromSelection({ mode: "manual", values: [], conditions: [] })).toBeNull()
  })

  it("labels inherited filters in human-readable form", () => {
    expect(filterLabel({ code: "inStock", args: {} })).toBe("In stock")
    expect(filterLabel({ code: "price_between", args: { min: 10, max: 20 } })).toBe(
      "Price between (min: 10, max: 20)",
    )
    expect(inheritedFilterGroups(detail.inheritedFilters)).toEqual([
      { parentId: "col_parent", parentName: "Parent", labels: ["In stock"] },
    ])
  })

  it("rejects an invalid position on update while allowing empty and whole numbers", () => {
    const values = toCollectionValues(detail, ["en", "tr"])
    for (const position of ["-1", "1.5"]) {
      const updated = buildCollectionUpdate(detail, { ...values, position })
      expect(updated.errors.position).toBeTruthy()
    }
    expect(buildCollectionUpdate(detail, { ...values, position: "" }).errors).toEqual({})
    expect(buildCollectionUpdate(detail, { ...values, position: "2" }).errors).toEqual({})
  })

  it("omits an untouched, never stored language but keeps a cleared stored one", () => {
    const values = toCollectionValues(detail, ["en", "tr", "de"])
    const updated = buildCollectionUpdate(detail, values)
    expect(updated.errors).toEqual({})
    expect(updated.input.translations?.map((item) => item.lang)).toEqual(["en", "tr"])

    const cleared = buildCollectionUpdate(detail, {
      ...values,
      translations: values.translations.map((item) =>
        item.lang === "tr" ? { ...item, name: "", slug: "", description: "" } : item,
      ),
    })
    expect(cleared.input.translations?.map((item) => item.lang)).toEqual(["en", "tr"])
    expect(cleared.errors.form).toBeTruthy()
  })
})
