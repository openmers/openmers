import { expect, it } from "vitest"
import {
  filledTranslations,
  firstLanguage,
  languageName,
  mainTranslation,
  mergeLangs,
  shownTranslations,
} from "./languages"

const text = (lang: string, name: string) => ({ lang, name })

it("names a language and keeps an unknown code", () => {
  expect(languageName("tr")).toBe("Turkish")
  expect(languageName("not a code")).toBe("not a code")
})

it("puts the shop's languages first, trims and drops doubles", () => {
  expect(mergeLangs([{ lang: "tr" }, { lang: "de" }], ["en", " tr ", "", "fr"])).toEqual([
    "en",
    "tr",
    "fr",
    "de",
  ])
})

it("leaves untouched new languages out but keeps a stored one that was emptied", () => {
  const items = [text("de", "Hemd"), { lang: "en", name: " " }, text("tr", "")]
  expect(filledTranslations(items).map((item) => item.lang)).toEqual(["de"])
  expect(filledTranslations(items, [{ lang: "tr" }]).map((item) => item.lang)).toEqual(["de", "tr"])
  expect(filledTranslations([text("de", "")])).toHaveLength(1)
})

it("opens the shop's main language unless only another one has text", () => {
  const items = [text("en", "Shirt"), text("de", "")]
  expect(firstLanguage(items, ["de", "en"])).toBe("en")
  expect(firstLanguage([text("en", "a"), text("de", "b")], ["de"])).toBe("de")
  expect(firstLanguage([text("de", "")], ["de"])).toBe("de")
})

it("calls a record by its name in the shop's main language, or what there is", () => {
  const items = [text("en", "Shirt"), text("tr", "Gömlek")]
  expect(mainTranslation(items, ["tr", "en"])?.name).toBe("Gömlek")
  expect(mainTranslation([text("en", "Shirt"), text("tr", "")], ["tr", "en"])?.name).toBe("Shirt")
  expect(mainTranslation([] as { lang: string }[], ["tr"])).toBeUndefined()
})

it("hides texts in a language the shop took out, unless a record has no others", () => {
  const items = [text("en", "Shirt"), text("tr", "Gömlek")]
  expect(shownTranslations(items, ["tr"])).toEqual([{ lang: "tr", name: "Gömlek", index: 1 }])
  expect(shownTranslations([text("tr", ""), text("en", "Shirt")], ["tr"])).toHaveLength(2)
})
