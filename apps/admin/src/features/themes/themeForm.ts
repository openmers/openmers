import type { ContractClient, contract } from "@openmers/contract"
import { RpcError } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

type Client = ContractClient<typeof contract>

/** API state for `admin.themes.state`; the active channel comes from the request header. */
export type ThemeState = Awaited<ReturnType<Client["admin"]["themes"]["state"]>>
export type ThemeBuild = NonNullable<ThemeState["publishedBuild"]>

export type ParsedSettings =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; error: string }

/** Keys the core theme CSS variable mapper understands; other keys stay untouched. */
export const COLOR_SETTING_KEYS = [
  "primaryColor",
  "accentColor",
  "backgroundColor",
  "foregroundColor",
] as const
export type ColorSettingKey = (typeof COLOR_SETTING_KEYS)[number]
export const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
export const INVALID_COLOR_MESSAGE = m.use_a_hex_color_such_as_rgb_or()

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_PATTERN.test(value)
}

/** Current color field values; non-string values are shown as empty and caught by validation. */
export function readColorFields(
  settings: Record<string, unknown>,
): Record<ColorSettingKey, string> {
  const fields = {} as Record<ColorSettingKey, string>
  for (const key of COLOR_SETTING_KEYS) {
    const value = settings[key]
    fields[key] = typeof value === "string" ? value : ""
  }
  return fields
}

/** Writes one color key into the settings object; empty input removes the key. Unknown keys stay. */
export function applyColorField(
  settings: Record<string, unknown>,
  key: ColorSettingKey,
  value: string,
): Record<string, unknown> {
  const next = { ...settings }
  const trimmed = value.trim()
  if (trimmed === "") delete next[key]
  else next[key] = trimmed
  return next
}

/** Validation errors for present color keys; missing keys are allowed. */
export function colorFieldErrors(
  settings: Record<string, unknown>,
): Partial<Record<ColorSettingKey, string>> {
  const errors: Partial<Record<ColorSettingKey, string>> = {}
  for (const key of COLOR_SETTING_KEYS) {
    const value = settings[key]
    if (value === undefined) continue
    if (typeof value !== "string" || !HEX_COLOR_PATTERN.test(value)) {
      errors[key] = INVALID_COLOR_MESSAGE
    }
  }
  return errors
}

/** Draft settings when present, otherwise the published copy the API returns. */
export function settingsText(state: ThemeState): string {
  return JSON.stringify(state.settings.draft ?? state.settings.published, null, 2)
}

/** Validates the textarea before submit; the API accepts any JSON object. */
export function parseSettings(text: string): ParsedSettings {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: m.settings_must_be_valid_json() }
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: m.settings_must_be_a_json_object() }
  }
  return { ok: true, value: parsed as Record<string, unknown> }
}

function sortedKeyJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null"
  if (Array.isArray(value)) return `[${value.map(sortedKeyJson).join(",")}]`
  const entries = Object.entries(value)
    .filter(([, item]) => item !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, item]) => `${JSON.stringify(key)}:${sortedKeyJson(item)}`)
  return `{${entries.join(",")}}`
}

/** Settings are free-form JSON saved as typed, so key order alone must not count as a change. */
export function sameSettings(a: unknown, b: unknown): boolean {
  return sortedKeyJson(a) === sortedKeyJson(b)
}

/** A stable label for a build row; the contract has no display name. */
export function buildLabel(build: ThemeBuild): string {
  return `${build.shellVersion} · ${build.commitSha.slice(0, 7)}`
}

export function buildColor(build: ThemeBuild): "green" | "orange" | "red" | "grey" {
  if (build.state === "ready") return "green"
  if (build.state === "failed") return "red"
  return build.state === "building" ? "orange" : "grey"
}

/** Prefers the API's own message over the generic mapping when it adds detail. */
export function serverErrorMessage(error: unknown): string {
  if (
    error instanceof RpcError &&
    error.message.length > 0 &&
    error.message !== humanize(error.code)
  ) {
    return error.message
  }
  return toApiError(error).message
}

/** A stale `expectedVersion` means another admin saved first; reload and retry. */
export function isConflict(error: unknown): boolean {
  return apiErrorCode(error) === "CONFLICT"
}

function humanize(code: string): string {
  return code
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
}
