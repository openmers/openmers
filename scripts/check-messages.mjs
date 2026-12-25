// Fails when a language misses a text, has one that is gone, or lost a `{hole}` of the English one.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dirname, "..")
const holes = (text) => new Set(text.match(/\{\w+\}/g) ?? [])
const forms = (message) =>
  typeof message === "string" ? [message] : message.flatMap(({ match }) => Object.values(match))

const source = readFileSync(join(root, "packages/contract/src/shared/locales.ts"), "utf8")
const known = source.match(/LOCALES = \[(.*)\]/)?.[1].replace(/[" ]/g, "")

let bad = 0
for (const home of ["apps/storefront", "apps/admin", "packages/core", "packages/ui"]) {
  const settings = join(root, home, "project.inlang/settings.json")
  if (!existsSync(settings)) continue
  const { baseLocale, locales } = JSON.parse(readFileSync(settings, "utf8"))
  if (locales.join() !== known) {
    bad += 1
    console.error(`${home}: its languages differ from LOCALES in packages/contract`)
  }
  const read = (locale) =>
    JSON.parse(readFileSync(join(root, home, `messages/${locale}.json`), "utf8"))
  const base = read(baseLocale)
  const fail = (locale, key, why) => {
    bad += 1
    console.error(`${home}/messages/${locale}.json: ${key} ${why}`)
  }
  for (const locale of locales) {
    const texts = read(locale)
    for (const key of Object.keys(texts)) if (!(key in base)) fail(locale, key, "is not used")
    for (const [key, message] of Object.entries(base)) {
      if (!(key in texts)) fail(locale, key, "is missing")
      if (!(key in texts) || key === "$schema") continue
      const allowed = new Set(forms(message).flatMap((text) => [...holes(text)]))
      const last = forms(texts[key]).at(-1) ?? ""
      if (!last.trim()) fail(locale, key, "is empty")
      const got = holes(last)
      if (got.size !== allowed.size || [...got].some((hole) => !allowed.has(hole))) {
        fail(locale, key, `needs ${[...allowed].join(" ")}`)
      }
    }
  }
}
// `.astro` files are not type-checked: a text with a hole, called without it, reads "undefined"
const shop = join(root, "apps/storefront")
const texts = JSON.parse(readFileSync(join(shop, "messages/en.json"), "utf8"))
for (const file of readdirSync(join(shop, "src"), { recursive: true })) {
  if (!file.endsWith(".astro")) continue
  const code = readFileSync(join(shop, "src", file), "utf8")
  for (const [, key] of code.matchAll(/\bm\.(\w+)\(\)/g)) {
    if (!texts[key] || forms(texts[key]).every((text) => holes(text).size === 0)) continue
    bad += 1
    console.error(`apps/storefront/src/${file}: ${key} is called without its values`)
  }
}
if (bad > 0) process.exit(1)
console.log("check:messages ok")
