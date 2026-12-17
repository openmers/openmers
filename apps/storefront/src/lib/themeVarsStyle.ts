const KEY = /^--[a-zA-Z0-9-]+$/
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

/** Builds the inline custom-property style for the root element; drops invalid entries. */
export function themeVarsStyle(themeVars: Record<string, string> | undefined): string | undefined {
  if (!themeVars) return undefined
  const entries = Object.entries(themeVars)
    .filter(([key, value]) => KEY.test(key) && HEX_COLOR.test(value))
    .map(([key, value]) => `${key}: ${value}`)
  return entries.length > 0 ? entries.join("; ") : undefined
}
