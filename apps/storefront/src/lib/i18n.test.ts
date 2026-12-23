import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import tr from "../themes/default/locales/tr.json"
import { pageLang, requestTranslator, t, translator } from "./i18n"

const SRC = join(import.meta.dirname, "..")
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.(ts|astro)$/.test(file) && !file.includes(".test."))
  .map((file) => ({ file, text: readFileSync(join(SRC, file), "utf8") }))

/** Texts for machines or for the merchant, not for shoppers. */
const NOT_THEME = /llmsTxt|robots|structuredData|jsonld|[fF]eed|errorAnswer|middleware|pixelEvents/

/** `t("…")` calls, plus message tables: `code: "Sentence",` and `return "Sentence"`. */
function shopperTexts(file: string, text: string): string[] {
  const calls = [...text.matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g)]
  const tables = /^lib/.test(file)
    ? [...text.matchAll(/^\s*(?:(?:\w+|"[\w-]+"|\[\w+\]):|return)\s*("[A-Z][a-z][^"\\\n]*"),?$/gm)]
    : []
  return [...calls, ...tables].map((match) => JSON.parse(match[1] ?? '""') as string)
}

describe("theme texts", () => {
  it("has a Turkish text for every text a shopper can see, with the same holes", () => {
    const texts = tr as Record<string, string>
    const found = files
      .filter(({ file }) => !NOT_THEME.test(file))
      .flatMap(({ file, text }) => shopperTexts(file, text))
    expect(found.length).toBeGreaterThan(300)
    expect([...new Set(found)].filter((text) => !(text in texts))).toEqual([])
    const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    for (const [text, turkish] of Object.entries(texts)) {
      expect(holes(turkish), text).toEqual(holes(text))
    }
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

describe("translator", () => {
  it("fills holes, keeps unknown texts and falls back to English", () => {
    const turkish = translator("tr-TR")
    expect(turkish("Order {number}", { number: "7" })).toBe("Sipariş 7")
    expect(turkish("Linen Shirt")).toBe("Linen Shirt")
    expect(turkish("constructor")).toBe("constructor")
    expect(turkish(null)).toBe("")
    expect(translator("de")("Cart")).toBe("Cart")
    expect(t("Cart")).toBe("Cart")
    expect(requestTranslator.run(turkish, () => t("Cart"))).toBe("Sepet")
  })

  it("reads the page language from the address", () => {
    const info = { defaultLang: "en", langs: ["en", "tr"] }
    expect(pageLang("/tr/urunler/gomlek", info)).toBe("tr")
    expect(pageLang("/products/shirt", info)).toBe("en")
    expect(pageLang("/tr", null)).toBe("en")
  })
})
