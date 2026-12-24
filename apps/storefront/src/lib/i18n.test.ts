import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { m } from "../paraglide/messages.js"
import { locales } from "../paraglide/runtime.js"
import { directionOf, localeOf, pageLang, requestLocale, t } from "./i18n"

const SRC = join(import.meta.dirname, "..")
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.(ts|astro)$/.test(file) && !/\.test\.|^paraglide/.test(file))
  .map((file) => ({ file, text: readFileSync(join(SRC, file), "utf8") }))

/** Texts for machines or for the merchant, not for shoppers. */
const NOT_THEME = /llmsTxt|robots|structuredData|jsonld|[fF]eed|errorAnswer|middleware|pixelEvents/

/** Message tables, whose English text goes through `t` later: `code: "Sentence",` and `return "Sentence"`. */
const tableTexts = (text: string) =>
  [...text.matchAll(/^\s*(?:(?:\w+|"[\w-]+"|\[\w+\]):|return)\s*("[A-Z][a-z][^"\\\n]*"),?$/gm)].map(
    (match) => JSON.parse(match[1] ?? '""') as string,
  )

describe("theme texts", () => {
  it("knows every text a table hands to the theme", () => {
    const found = files
      .filter(({ file }) => file.startsWith("lib") && !NOT_THEME.test(file))
      .flatMap(({ text }) => tableTexts(text))
    expect(found.length).toBeGreaterThan(100)
    const known = requestLocale.run("ar", () => found.filter((text) => t(text) === text))
    expect([...new Set(known)]).toEqual([])
  })

  it("leaves no plain sentence in a template", () => {
    const plain = files
      .filter(({ file }) => file.startsWith("themes"))
      .flatMap(({ file, text }) => {
        const markup = (text.split("---\n")[2] ?? "").replace(/<script[\s\S]*?<\/script>/g, "")
        return [...markup.matchAll(/(?<=>)\s*([A-Z][a-z]+[^<>{}=;]*?)\s*(?=<\/)/g)].map(
          (match) => `${file}: ${match[1]}`,
        )
      })
    // the one label people never see: a trap field for bots
    expect(plain.filter((line) => !line.endsWith(": Website"))).toEqual([])
  })
})

describe("the page's language", () => {
  it("reads messages in the request's language, with holes and plurals", () => {
    const cart = () => [m.cart(), m.order({ number: "7" }), t("Order cancelled"), t("Linen Shirt")]
    expect(cart()).toEqual(["Cart", "Order 7", "Order cancelled", "Linen Shirt"])
    expect(requestLocale.run("tr", cart)).toEqual([
      "Sepet",
      "Sipariş 7",
      "Sipariş iptal edildi",
      "Linen Shirt",
    ])
    expect(m.review_count({ count: 1 })).toBe("1 review")
    expect(requestLocale.run("ar", () => m.review_count({ count: 2 }))).toBe("تقييمان")
    expect([t(null), t("constructor")]).toEqual(["", "constructor"])
  })

  it("keeps pages that render at the same time apart", async () => {
    const page = (locale: (typeof locales)[number]) =>
      requestLocale.run(locale, async () => {
        await new Promise((resolve) => setTimeout(resolve, 5))
        return m.cart()
      })
    expect(await Promise.all(locales.map(page))).toEqual(["Cart", "Sepet", "السلة"])
  })

  it("falls back to English texts and knows which way a language is written", () => {
    expect([localeOf("tr-TR"), localeOf("AR"), localeOf("de")]).toEqual(["tr", "ar", "en"])
    expect([directionOf("ar"), directionOf("he-IL"), directionOf("tr")]).toEqual([
      "rtl",
      "rtl",
      "ltr",
    ])
  })

  it("reads the page language from the address", () => {
    const info = { defaultLang: "en", langs: ["en", "tr"] }
    expect(pageLang("/tr/urunler/gomlek", info)).toBe("tr")
    expect(pageLang("/products/shirt", info)).toBe("en")
    expect(pageLang("/tr", null)).toBe("en")
  })
})
