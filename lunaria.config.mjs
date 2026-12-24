import { readFileSync } from "node:fs"
import { defineConfig } from "@lunariajs/core/config"

// `pnpm translations`: a page of the languages that did not follow a change of the English texts.
// Missing keys fail `pnpm check:messages`; "dictionary" files cannot hold our plural forms.
const { baseLocale, locales } = JSON.parse(
  readFileSync(new URL("apps/storefront/project.inlang/settings.json", import.meta.url), "utf8"),
)
const names = new Intl.DisplayNames(["en"], { type: "language" })
const locale = (lang) => ({ lang, label: names.of(lang) ?? lang })

export default defineConfig({
  repository: { name: "openmers/openmers" },
  sourceLocale: locale(baseLocale),
  locales: locales.filter((lang) => lang !== baseLocale).map(locale),
  files: ["apps/storefront", "apps/admin", "packages/core", "packages/ui"].map((home) => ({
    include: [`${home}/messages/${baseLocale}.json`],
    pattern: `${home}/messages/@lang.json`,
    type: "universal",
  })),
  dashboard: { title: "Openmers translations" },
  outDir: "dist/translations",
})
