import { checkDependencies } from "./checkDependencies"
import { checkManifest } from "./checkManifest"
import { FORBIDDEN_PATTERNS } from "./forbiddenPatterns"

export type ThemeFile = { path: string; content: string }
export type ThemeProblem = { path: string; line: number; rule: string }

const SOURCE = /\.(?:[cm]?[jt]sx?|astro|svelte)$/

/**
 * Static check of a theme tree (paths relative to the theme root): every forbidden pattern hit in
 * source files, then the `theme.json` manifest and the `package.json` dependency allowlist.
 */
export function checkTheme(files: readonly ThemeFile[]): ThemeProblem[] {
  const problems: ThemeProblem[] = []
  for (const file of files) {
    if (!SOURCE.test(file.path)) continue
    file.content.split("\n").forEach((text, index) => {
      for (const { name, pattern } of FORBIDDEN_PATTERNS) {
        if (pattern.test(text)) problems.push({ path: file.path, line: index + 1, rule: name })
      }
    })
  }
  return [...problems, ...checkManifest(files), ...checkDependencies(files)]
}
