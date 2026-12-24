import { m } from "../../paraglide/messages.js"

// Mirrors `personalizationPatternProblem` in @openmers/core; the admin package cannot import core.

const PATTERN_MAX_LENGTH = 200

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

export function patternProblem(pattern: string): string | null {
  if (pattern.length > PATTERN_MAX_LENGTH) {
    return m.pattern_is_too_long_max_characters({ max: PATTERN_MAX_LENGTH })
  }
  const groups: boolean[] = []
  let i = 0
  while (i < pattern.length) {
    const char = pattern[i]
    if (char === "\\") {
      const next = pattern[i + 1]
      if (next !== undefined && next >= "1" && next <= "9") {
        return m.pattern_cannot_use_backreferences()
      }
      if (next === "k" && (pattern[i + 2] === "<" || pattern[i + 2] === "'")) {
        return m.pattern_cannot_use_backreferences()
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
        return m.pattern_cannot_use_lookahead_or_lookbehind()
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
          return m.pattern_is_not_a_valid_regular_expression()
        }
      }
      continue
    }
    if (char === ")") {
      const innerHasQuantifier = groups.pop() ?? false
      const nextIsQuantifier = isQuantifierAt(pattern, i + 1)
      if (innerHasQuantifier && nextIsQuantifier) return m.pattern_cannot_use_nested_quantifiers()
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
    return m.pattern_is_not_a_valid_regular_expression()
  }
  return null
}
