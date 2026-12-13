import type { ContractClient, contract } from "@openmers/contract"
import { RpcError } from "../../lib/api"
import { apiErrorCode, toApiError } from "../../lib/apiError"

type Client = ContractClient<typeof contract>

/** API state for `admin.themes.state`; the active channel comes from the request header. */
export type ThemeState = Awaited<ReturnType<Client["admin"]["themes"]["state"]>>
export type ThemeBuild = NonNullable<ThemeState["publishedBuild"]>

export type ParsedSettings =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; error: string }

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
    return { ok: false, error: "Settings must be valid JSON." }
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Settings must be a JSON object." }
  }
  return { ok: true, value: parsed as Record<string, unknown> }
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
