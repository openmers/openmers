import { describe, expect, it } from "vitest"
import { toCustomFields } from "./customFields"

const show = (type: string, value: unknown, lang = "en") =>
  toCustomFields([{ key: "a", name: "A", type, value }], {
    lang,
    defaultLang: "en",
    timeZone: "Europe/Istanbul",
  })[0]

describe("toCustomFields", () => {
  it("writes each type for the page's language", () => {
    expect(show("decimal", 1234.5, "tr")?.values).toEqual(["1.234,5"])
    expect(show("weight", { value: 1.5, unit: "kg" })?.values).toEqual(["1.5 kg"])
    expect(show("date", "2026-05-01")?.values).toEqual(["May 1, 2026"])
    expect(show("dateTime", Date.UTC(2026, 4, 1, 21, 30))?.values[0]).toContain("May 2, 2026")
    expect(show("boolean", false)?.values).toEqual(["No"])
    expect(show("rating", 4)?.values).toEqual(["4 / 5"])
    expect(show("text", ["Red", "Blue"])).toMatchObject({ kind: "text", values: ["Red", "Blue"] })
    expect(show("url", "https://a.example")?.kind).toBe("link")
    expect(show("money", { amount: 1250, currency: "USD" })?.values).toEqual(["$12.50"])
    expect(show("language", "tr")?.values).toEqual(["Turkish"])
    expect(show("email", "a@b.co")).toMatchObject({ kind: "link", values: ["mailto:a@b.co"] })
    expect(show("link", { text: "Guide", url: "https://a.example" })?.records).toEqual([
      { kind: "link", name: "Guide", href: "https://a.example" },
    ])
    expect(show("richText", "<p>x</p>")?.kind).toBe("html")
  })

  it("links records and opens content entries", () => {
    const records = show(
      "reference",
      [
        { kind: "product", name: "Mug", slug: "mug" },
        { kind: "file", name: "a.pdf", url: "/a.pdf", mime: "application/pdf" },
        {
          kind: "entry",
          name: "Chart",
          fields: [{ key: "s", name: "Small", type: "integer", value: 36 }],
        },
        { kind: "gone" },
      ],
      "tr",
    )?.records
    expect(records).toMatchObject([
      { kind: "link", name: "Mug", href: "/tr/urunler/mug" },
      { kind: "file", url: "/a.pdf" },
      { kind: "entry", name: "Chart", fields: [{ name: "Small", values: ["36"] }] },
    ])
  })

  it("is empty for an answer without fields", () => {
    expect(toCustomFields(undefined, { lang: "en", defaultLang: "en" })).toEqual([])
  })
})
