// Bundles what draws a view of an app on the server (`packages/app-view/src/remote/once.ts`) into one text: the API
// hands it to the closed code runner beside the app's own files. Runs after `pnpm install` and before each API build.
import { existsSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"

const root = join(import.meta.dirname, "..")
const { build } = createRequire(join(root, "apps/api/package.json"))("esbuild")

const { outputFiles } = await build({
  entryPoints: [join(root, "packages/app-view/src/remote/once.ts")],
  bundle: true,
  write: false,
  minify: true,
  format: "esm",
  platform: "neutral",
  mainFields: ["module", "main"],
  target: "es2022",
  define: { "process.env.NODE_ENV": '"production"' },
})
const home = join(root, "apps/api/src/admin/storeApps")
if (existsSync(home)) {
  writeFileSync(
    join(home, "appRuntime.generated.ts"),
    `// Made by scripts/app-runtime.mjs.\nexport const APP_RUNTIME: string = ${JSON.stringify(outputFiles[0].text)}\n`,
  )
}
