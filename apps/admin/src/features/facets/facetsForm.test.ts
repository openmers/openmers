import { describe, expect, it } from "vitest"
import {
  buildFacetCreate,
  buildFacetUpdate,
  buildFacetValueUpdate,
  channelLanguages,
  type FacetDetail,
  type FacetValueDetail,
  mergeLangs,
  sameFacetValues,
  toFacetValues,
} from "./facetsForm"

describe("mergeLangs", () => {
  it("keeps stored languages first, then trimmed new ones, without blanks or duplicates", () => {
    expect(mergeLangs([{ lang: "tr" }, { lang: "de" }], ["en", " tr ", "", "fr"])).toEqual([
      "tr",
      "de",
      "en",
      "fr",
    ])
  })
})

describe("toFacetValues", () => {
  it("keeps stored names and adds empty names for missing languages", () => {
    const facet = { code: "color", private: true, translations: [{ lang: "de", name: "Farbe" }] }
    expect(toFacetValues(facet as unknown as FacetDetail, ["en"])).toEqual({
      code: "color",
      private: true,
      translations: [
        { lang: "de", name: "Farbe" },
        { lang: "en", name: "" },
      ],
    })
  })
})

describe("validation", () => {
  it("requires a code and names every language missing a name", () => {
    const { errors } = buildFacetCreate({
      code: "  ",
      private: false,
      translations: [
        { lang: "en", name: " " },
        { lang: "tr", name: "Renk" },
        { lang: "de", name: "" },
      ],
    })
    expect(errors).toEqual({
      code: "Code is required.",
      translations: "Name is required for: en, de.",
    })
  })

  it("caps code at 64 and names at 200 characters, and needs at least one language", () => {
    expect(
      buildFacetCreate({ code: "c".repeat(65), private: false, translations: [] }).errors,
    ).toEqual({
      code: "Code must be at most 64 characters.",
      translations: "At least one language is required.",
    })
    const long = buildFacetCreate({
      code: "c",
      private: false,
      translations: [{ lang: "en", name: "n".repeat(201) }],
    })
    expect(long.errors).toEqual({ translations: "Names must be at most 200 characters." })
  })

  it("trims input and keys updates by the stored code", () => {
    const base = { code: "old" } as unknown as FacetDetail
    const { input, errors } = buildFacetUpdate(base, {
      code: " new ",
      private: true,
      translations: [{ lang: " en ", name: " Size " }],
    })
    expect(errors).toEqual({})
    expect(input).toEqual({
      code: "old",
      patch: { code: "new", private: true, translations: [{ lang: "en", name: "Size" }] },
    })
    const value = buildFacetValueUpdate("size", { code: "s" } as unknown as FacetValueDetail, {
      code: "small",
      translations: [{ lang: "en", name: "Small" }],
    })
    expect(value.input).toEqual({
      facetCode: "size",
      code: "s",
      patch: { code: "small", translations: [{ lang: "en", name: "Small" }] },
    })
  })
})

describe("sameFacetValues", () => {
  it("ignores order but not size or the facet code", () => {
    const a = { facetCode: "color", code: "red" }
    const b = { facetCode: "size", code: "m" }
    expect(sameFacetValues([a, b], [b, a])).toBe(true)
    expect(sameFacetValues([a], [a, b])).toBe(false)
    expect(sameFacetValues([a], [{ facetCode: "size", code: "red" }])).toBe(false)
  })

  it("counts duplicates", () => {
    const a = { facetCode: "color", code: "red" }
    const b = { facetCode: "size", code: "m" }
    expect(sameFacetValues([a, a], [a, b])).toBe(false)
    expect(sameFacetValues([a, b], [a, a])).toBe(false)
    expect(sameFacetValues([a, a, b], [b, a, a])).toBe(true)
  })
})

describe("channelLanguages", () => {
  it("returns unique trimmed default languages", () => {
    expect(channelLanguages(undefined)).toEqual([])
    expect(
      channelLanguages([
        { defaultLang: "en" },
        { defaultLang: " en " },
        { defaultLang: "" },
        { defaultLang: "tr" },
      ]),
    ).toEqual(["en", "tr"])
  })
})
