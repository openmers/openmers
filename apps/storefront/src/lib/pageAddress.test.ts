import { describe, expect, it } from "vitest"
import { langInPath, pageOf, visiblePath } from "./pageAddress"

const info = { code: "web", type: "b2c" as const, defaultLang: "tr", langs: ["tr", "ar"] }

describe("page address", () => {
  it("finds the default language's pages under its prefix", () => {
    expect(pageOf("/", info)).toBe("/tr")
    expect(pageOf("/urunler/kahve", info)).toBe("/tr/urunler/kahve")
    expect(pageOf("/ar/checkout", info)).toBeNull()
    expect(pageOf("/xx/checkout", info)).toBe("/tr/xx/checkout")
    expect(pageOf("/", null)).toBe("/en")
  })

  it("leaves files and pages without a language where they are", () => {
    for (const path of [
      "/sitemap.xml",
      "/ar/blog/feed.xml",
      "/unsubscribe",
      "/visit",
      "/discount/SAVE",
    ]) {
      expect(pageOf(path, info)).toBeNull()
    }
  })

  it("reads what the visitor sees after a rewrite", () => {
    const url = new URL("http://shop.test/tr/checkout")
    const rewritten = { url, params: { lang: "tr" }, originPathname: "/checkout" }
    expect(visiblePath(rewritten)).toBe("/checkout")
    expect(langInPath(rewritten)).toBeUndefined()
    expect(langInPath({ ...rewritten, originPathname: "/tr/checkout" })).toBe("tr")
    expect(langInPath({ params: {} })).toBeUndefined()
  })
})
