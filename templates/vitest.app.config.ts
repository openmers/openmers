import { join } from "node:path"
import { defineConfig } from "vitest/config"

const source = (path: string) => join(import.meta.dirname, "..", path)

/** What a small app imports; `pnpm app test` and the shop's own test run share it. */
export const appAlias = {
  "@openmers/app/testing": source("apps/api/src/appKit/testing.ts"),
  "@openmers/app": source("apps/admin/src/appFrame/app.ts"),
  nanostores: source("apps/admin/node_modules/nanostores"),
  vitest: source("node_modules/vitest"),
}

export default defineConfig({
  // beside the tools, not in the folder of the app
  cacheDir: source("node_modules/.vite-apps"),
  resolve: { alias: appAlias },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    testTimeout: 20_000,
    fsModuleCache: true,
  },
})
