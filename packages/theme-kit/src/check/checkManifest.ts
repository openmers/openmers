import type { ThemeFile, ThemeProblem } from "./checkTheme"
import { jsonKeyLine } from "./jsonLine"

export const MANIFEST_PATH = "theme.json"

/** Theme contract version the shell implements (`DEFAULT_SHELL_VERSION` in core); `engine` must accept it. */
export const THEME_ENGINE_VERSION = "1.0.0"

type Version = [number, number, number]

function parseVersion(text: string): Version | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(text)
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null
}

function compare(a: Version, b: Version): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
}

/**
 * Does `version` fall in `range`? Accepts `*`, `x.y.z`, `^x.y.z`, `~x.y.z`, `>=x.y.z`.
 * shortcut: no `||`, hyphen ranges or prereleases; switch to a semver parser if themes need them.
 */
export function satisfiesEngine(version: string, range: string): boolean {
  const current = parseVersion(version)
  const trimmed = range.trim()
  if (!current) return false
  if (trimmed === "*") return true
  const match = /^(\^|~|>=)?\s*(.+)$/.exec(trimmed)
  const base = match?.[2] ? parseVersion(match[2]) : null
  if (!base) return false
  const atLeast = compare(current, base) >= 0
  switch (match?.[1]) {
    case "^":
      return atLeast && current[0] === base[0] && (base[0] > 0 || current[1] === base[1])
    case "~":
      return atLeast && current[0] === base[0] && current[1] === base[1]
    case ">=":
      return atLeast
    default:
      return compare(current, base) === 0
  }
}

/** `theme.json` at the theme root: present, JSON, an `engine` range the shell meets, a boolean `supports.b2b`. */
export function checkManifest(
  files: readonly ThemeFile[],
  engineVersion: string = THEME_ENGINE_VERSION,
): ThemeProblem[] {
  const file = files.find((entry) => entry.path === MANIFEST_PATH)
  if (!file) return [{ path: MANIFEST_PATH, line: 1, rule: "manifest missing" }]
  let manifest: unknown
  try {
    manifest = JSON.parse(file.content)
  } catch {
    manifest = null
  }
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return [{ path: MANIFEST_PATH, line: 1, rule: "manifest json" }]
  }
  const { engine, supports } = manifest as { engine?: unknown; supports?: unknown }
  const problems: ThemeProblem[] = []
  if (typeof engine !== "string" || !satisfiesEngine(engineVersion, engine)) {
    problems.push({
      path: MANIFEST_PATH,
      line: jsonKeyLine(file.content, "engine"),
      rule: "engine",
    })
  }
  const b2b = supports && typeof supports === "object" ? (supports as { b2b?: unknown }).b2b : null
  if (typeof b2b !== "boolean") {
    const line = jsonKeyLine(file.content, "supports")
    problems.push({ path: MANIFEST_PATH, line, rule: "supports.b2b" })
  }
  return problems
}
