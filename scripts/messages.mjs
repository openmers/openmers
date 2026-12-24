// Turns every `messages/{locale}.json` into the typed functions in `src/paraglide` (git-ignored).
// Runs after `pnpm install`; run `pnpm messages` after editing a text.
import { existsSync } from "node:fs"
import { join } from "node:path"
import { compile } from "@inlang/paraglide-js"

const root = join(import.meta.dirname, "..")
const homes = ["apps/storefront", "apps/admin", "packages/core"].map((home) => join(root, home))

for (const home of homes) {
  const project = join(home, "project.inlang")
  if (!existsSync(project)) continue
  await compile({
    project,
    outdir: join(home, "src/paraglide"),
    strategy: ["globalVariable", "baseLocale"],
    outputStructure: "locale-modules",
    emitTsDeclarations: true,
    emitReadme: false,
    emitGitIgnore: false,
    emitPrettierIgnore: false,
  })
}
