// Merchant-supplied text-field patterns are run against shopper input, so only a safe subset is
// allowed: no backreferences, no lookaround and no nested quantifiers. Mirrored in the admin form
// (apps/admin/src/features/products/personalizationForm.ts), which cannot import core.
export const PERSONALIZATION_PATTERN_MAX_LENGTH = 200

function isQuantifierAt(pattern: string, index: number): boolean {
  const char = pattern[index]
  if (char === "*" || char === "+" || char === "?") return true
  if (char !== "{") return false
  return /^\{\d+(,\d*)?\}/.test(pattern.slice(index))
}

function quantifierEnd(pattern: string, index: number): number {
  if (pattern[index] === "{") {
    const match = /^\{\d+(,\d*)?\}/.exec(pattern.slice(index))
    if (match) return index + match[0].length
  }
  return index + 1
}

/** First safety problem with a pattern, or `null` when it is a valid pattern in the safe subset. */
export function personalizationPatternProblem(pattern: string): string | null {
  if (pattern.length > PERSONALIZATION_PATTERN_MAX_LENGTH) {
    return `pattern is too long (max ${PERSONALIZATION_PATTERN_MAX_LENGTH} characters)`
  }

  const groups: boolean[] = []
  let i = 0
  while (i < pattern.length) {
    const char = pattern[i]
    if (char === "\\") {
      const next = pattern[i + 1]
      if (next !== undefined && next >= "1" && next <= "9") {
        return "pattern cannot use backreferences"
      }
      if (next === "k" && (pattern[i + 2] === "<" || pattern[i + 2] === "'")) {
        return "pattern cannot use backreferences"
      }
      i += 2
      continue
    }
    if (char === "[") {
      i += 1
      while (i < pattern.length && pattern[i] !== "]") {
        i += pattern[i] === "\\" ? 2 : 1
      }
      i += 1
      continue
    }
    if (char === "(") {
      if (
        pattern.startsWith("(?=", i) ||
        pattern.startsWith("(?!", i) ||
        pattern.startsWith("(?<=", i) ||
        pattern.startsWith("(?<!", i)
      ) {
        return "pattern cannot use lookahead or lookbehind"
      }
      groups.push(false)
      i += 1
      if (pattern[i] === "?") {
        if (pattern[i + 1] === ":") {
          i += 2
        } else if (pattern[i + 1] === "<") {
          const end = pattern.indexOf(">", i + 2)
          i = end === -1 ? pattern.length : end + 1
        } else if (pattern[i + 1] === "P" && pattern[i + 2] === "<") {
          const end = pattern.indexOf(">", i + 3)
          i = end === -1 ? pattern.length : end + 1
        } else {
          return "pattern is not a valid regular expression"
        }
      }
      continue
    }
    if (char === ")") {
      const innerHasQuantifier = groups.pop() ?? false
      const nextIsQuantifier = isQuantifierAt(pattern, i + 1)
      if (innerHasQuantifier && nextIsQuantifier) {
        return "pattern cannot use nested quantifiers"
      }
      if (groups.length > 0 && (innerHasQuantifier || nextIsQuantifier)) {
        groups[groups.length - 1] = true
      }
      i += 1
      continue
    }
    if (isQuantifierAt(pattern, i)) {
      if (groups.length > 0) groups[groups.length - 1] = true
      i = quantifierEnd(pattern, i)
      continue
    }
    i += 1
  }

  try {
    new RegExp(`^(?:${pattern})$`, "u")
  } catch {
    return "pattern is not a valid regular expression"
  }
  return null
}
