import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { expect, it } from "vitest"
import { checkTheme, type ThemeFile } from "../../../packages/theme-kit/src"

// Every theme shipped in this repo must pass the same static check an imported theme gets.
const THEMES = join(import.meta.dirname, "../../../apps/storefront/src/themes")

function themeFiles(root: string): ThemeFile[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name)
      return { path: relative(root, path), content: readFileSync(path, "utf8") }
    })
}

it.each(readdirSync(THEMES))("theme %s passes checkTheme", (name) => {
  const files = themeFiles(join(THEMES, name))
  expect(files.some((file) => file.path === "theme.json")).toBe(true)
  expect(checkTheme(files)).toEqual([])
})
