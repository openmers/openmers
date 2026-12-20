import { describe, expect, it } from "vitest"
import {
  buildPageCreate,
  buildPageUpdate,
  emptyPage,
  mergeLangs,
  type PageDetail,
  type PageFormValues,
  toPageValues,
} from "./pagesForm"

const detail: PageDetail = {
  publicId: "pg_1",
  version: 2,
  status: "published",
  publishedAt: 1_700_000_000_000,
  robots: null,
  translations: [
    {
      lang: "en",
      title: "About",
      slug: "about",
      bodyMd: "# Hi",
      seoTitle: null,
      seoDescription: null,
    },
    {
      lang: "tr",
      title: "Hakkinda",
      slug: "hakkinda",
      bodyMd: "",
      seoTitle: null,
      seoDescription: null,
    },
  ],
  channelIds: ["chn_main"],
  createdAt: 0,
  updatedAt: 0,
}

describe("pages form", () => {
  it("merges offered languages without dropping stored ones", () => {
    expect(mergeLangs([{ lang: "tr" }, { lang: "en" }], ["en", "de", "de"])).toEqual([
      "tr",
      "en",
      "de",
    ])
  })

  it("maps a detail to values and validates create/update input", () => {
    const values = toPageValues(detail, ["en", "tr"])
    expect(values.translations.map((item) => item.lang)).toEqual(["en", "tr"])
    expect(values.translations[0]).toMatchObject({ title: "About", slug: "about" })
    expect(values.status).toBe("published")
    expect(values.publishedAt).toMatch(/^2023-11-1[45]T\d{2}:\d{2}$/)

    const empty = emptyPage(["en"])
    expect(buildPageCreate(empty).errors.form).toBeTruthy()

    const valid: PageFormValues = {
      ...empty,
      status: "draft",
      translations: [
        {
          lang: "en",
          title: "Legal",
          slug: "legal",
          bodyMd: "Terms",
          seoTitle: "",
          seoDescription: "",
        },
      ],
    }
    const created = buildPageCreate(valid)
    expect(created.errors).toEqual({})
    expect(created.input).toMatchObject({
      status: "draft",
      translations: [{ lang: "en", title: "Legal", slug: "legal", bodyMd: "Terms" }],
    })

    const updated = buildPageUpdate(detail, values)
    expect(updated.errors).toEqual({})
    expect(updated.input).toMatchObject({
      publicId: "pg_1",
      version: 2,
      // Local input has minute precision, so the stored seconds are dropped.
      patch: { publishedAt: 1_699_999_980_000 },
    })
    expect(updated.input.translations?.map((item) => item.slug)).toEqual(["about", "hakkinda"])
  })

  it("omits an untouched, never stored language but keeps a cleared stored one", () => {
    const values = toPageValues(detail, ["en", "tr", "de"])
    const updated = buildPageUpdate(detail, values)
    expect(updated.errors).toEqual({})
    expect(updated.input.translations?.map((item) => item.lang)).toEqual(["en", "tr"])
    expect(buildPageCreate(values).input.translations.map((item) => item.lang)).toEqual([
      "en",
      "tr",
    ])

    const cleared = buildPageUpdate(detail, {
      ...values,
      translations: values.translations.map((item) =>
        item.lang === "tr" ? { ...item, title: "", slug: "", bodyMd: "" } : item,
      ),
    })
    expect(cleared.input.translations?.map((item) => item.lang)).toEqual(["en", "tr"])
    expect(cleared.errors.form).toBeTruthy()
  })
})
