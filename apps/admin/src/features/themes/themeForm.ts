import type { ContractClient, contract } from "@openmers/contract"
import {
  colorKey,
  THEME_COLORS,
  THEME_SETTING_KEYS,
  themeChangesSchema,
} from "@openmers/contract/themeSettings"
import { RpcError } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

type Client = ContractClient<typeof contract>

/** API state for `admin.themes.state`; the active channel comes from the request header. */
export type ThemeState = Awaited<ReturnType<Client["admin"]["themes"]["state"]>>
export type ThemeBuild = NonNullable<ThemeState["publishedBuild"]>

/** The colors most shops set; a launch can change these for its time. */
export const MAIN_COLORS = ["primary", "accent", "background", "foreground"] as const
export const ALL_COLOR_KEYS = [false, true].flatMap((dark) =>
  THEME_COLORS.map((color) => colorKey(color, dark)),
)
const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

/** The main colors that are set and valid, by name. */
export const mainColorsOf = (settings: Record<string, unknown>): [string, string][] =>
  MAIN_COLORS.flatMap((color) => {
    const value = settings[colorKey(color)]
    return typeof value === "string" && HEX_COLOR_PATTERN.test(value) ? [[color, value]] : []
  })

/** Writes one setting; an empty one is taken out. Unknown keys stay. */
export function withSetting(
  settings: Record<string, unknown>,
  key: string,
  value: unknown,
): Record<string, unknown> {
  const { [key]: _, ...rest } = settings
  const next = typeof value === "string" ? value.trim() : value
  return next === "" || next === undefined ? rest : { ...rest, [key]: next }
}

/** Errors of the colors that are set. */
export function colorFieldErrors(settings: Record<string, unknown>): Record<string, string> {
  const bad = ALL_COLOR_KEYS.filter((key) => {
    const value = settings[key]
    return value !== undefined && !(typeof value === "string" && HEX_COLOR_PATTERN.test(value))
  })
  return Object.fromEntries(bad.map((key) => [key, m.use_a_hex_color_such_as_rgb_or()]))
}

/** Keys whose value the API would refuse. */
export const invalidSettings = (settings: Record<string, unknown>): string[] =>
  THEME_SETTING_KEYS.filter(
    (key) =>
      settings[key] !== undefined &&
      !themeChangesSchema.safeParse({ [key]: settings[key] }).success,
  )

/** What is different from the saved settings; `null` = taken out. */
export const changedSettings = (
  saved: Record<string, unknown>,
  now: Record<string, unknown>,
): Record<string, unknown> =>
  Object.fromEntries(
    THEME_SETTING_KEYS.filter((key) => saved[key] !== now[key]).map((key) => [
      key,
      now[key] ?? null,
    ]),
  )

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

function humanize(code: string): string {
  return code
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
}
