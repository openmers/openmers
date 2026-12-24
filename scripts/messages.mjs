// Turns every `messages/{locale}.json` into the typed functions in `src/paraglide` (git-ignored).
// Runs after `pnpm install`; run `pnpm messages` after editing a text.
import { existsSync } from "node:fs"
import { join } from "node:path"
import { compile } from "@inlang/paraglide-js"

const root = join(import.meta.dirname, "..")
// The admin's language is the browser's own; everywhere else the caller names it.
const homes = {
  "apps/storefront": ["globalVariable", "baseLocale"],
  "apps/admin": ["localStorage", "preferredLanguage", "baseLocale"],
  "packages/core": ["globalVariable", "baseLocale"],
  "packages/ui": ["globalVariable", "baseLocale"],
}

for (const [name, strategy] of Object.entries(homes)) {
  const home = join(root, name)
  const project = join(home, "project.inlang")
  if (!existsSync(project)) continue
  await compile({
    project,
    outdir: join(home, "src/paraglide"),
    strategy,
    localStorageKey: "openmers-lang",
    outputStructure: "locale-modules",
    emitTsDeclarations: true,
    emitReadme: false,
    emitGitIgnore: false,
    emitPrettierIgnore: false,
  })
}
