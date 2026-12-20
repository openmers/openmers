import type { ThemeFile, ThemeProblem } from "./checkTheme"
import { jsonKeyLine } from "./jsonLine"

/** Packages a theme may depend on: the framework, its UI kit and small styling helpers. */
export const ALLOWED_THEME_DEPENDENCIES: readonly string[] = [
  "@astrojs/check",
  "@astrojs/svelte",
  "@internationalized/date",
  "@lucide/svelte",
  "@nanostores/persistent",
  "@openmers/theme-kit",
  "@tailwindcss/vite",
  "astro",
  "bits-ui",
  "clsx",
  "nanostores",
  "svelte",
  "tailwind-merge",
  "tailwind-variants",
  "tailwindcss",
  "tw-animate-css",
  "typescript",
]

const FIELDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]

/**
 * Every package in the theme's root `package.json` must be on the allowlist; a self-host owner
 * widens it by passing their own list. No `package.json` means no dependencies to check.
 */
export function checkDependencies(
  files: readonly ThemeFile[],
  allowed: readonly string[] = ALLOWED_THEME_DEPENDENCIES,
): ThemeProblem[] {
  const file = files.find((entry) => entry.path === "package.json")
  if (!file) return []
  let pkg: unknown
  try {
    pkg = JSON.parse(file.content)
  } catch {
    pkg = null
  }
  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
    return [{ path: file.path, line: 1, rule: "package json" }]
  }
  const problems: ThemeProblem[] = []
  for (const field of FIELDS) {
    const deps = (pkg as Record<string, unknown>)[field]
    if (!deps || typeof deps !== "object") continue
    for (const name of Object.keys(deps)) {
      if (allowed.includes(name)) continue
      problems.push({
        path: file.path,
        line: jsonKeyLine(file.content, name),
        rule: `dependency ${name}`,
      })
    }
  }
  return problems
}
