const SETTING_TO_VARIABLE: Record<string, string> = {
  primaryColor: "--primary",
  accentColor: "--accent",
  backgroundColor: "--background",
  foregroundColor: "--foreground",
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

/**
 * Maps allow-listed published theme settings to existing token CSS custom properties.
 * Non-hex values and unknown keys are dropped so settings cannot inject CSS.
 */
export function themeSettingsToCssVars(settings: unknown): Record<string, string> {
  const vars: Record<string, string> = {}
  if (settings === null || typeof settings !== "object" || Array.isArray(settings)) return vars
  const record = settings as Record<string, unknown>
  for (const [key, variable] of Object.entries(SETTING_TO_VARIABLE)) {
    const value = record[key]
    if (typeof value === "string" && HEX_COLOR.test(value)) vars[variable] = value
  }
  return vars
}
