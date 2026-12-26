import type { AppPage } from "@openmers/contract/appFrame"

/** Names the scripts take from `kit`, or `null` when one of them takes it as a whole. */
export function usedOf(modules: AppPage["modules"], kit = "@openmers/ui"): Set<string> | null {
  const used = new Set<string>()
  for (const code of Object.values(modules)) {
    const asked = [...code.matchAll(new RegExp(`\\brequire\\((["'])${kit}\\1\\)`, "g"))].length
    const names = [...code.matchAll(new RegExp(`\\b(\\w+) = require\\((["'])${kit}\\2\\)`, "g"))]
    if (asked !== names.length) return null
    for (const [, name = ""] of names) {
      const uses = [
        ...code.matchAll(new RegExp(`(?<![\\w$.])${name}\\b(?! = require)(?:\\.(\\w+))?`, "g")),
      ]
      for (const [, part] of uses) {
        if (part === undefined) return null
        used.add(part)
      }
    }
  }
  return used
}
