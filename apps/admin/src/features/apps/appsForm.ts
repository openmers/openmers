import type { ContractClient, contract } from "@openmers/contract"
import { RpcError } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

type Client = ContractClient<typeof contract>
export type AppListItem = Awaited<ReturnType<Client["admin"]["apps"]["list"]>>["items"][number]

export type AppStatus = AppListItem["status"]

export function kindLabel(kind: AppListItem["kind"]): string {
  return kind === "manifest" ? "Manifest" : "Private"
}

export function statusLabel(status: AppStatus): string {
  if (status === "active") return "Active"
  return status === "installing" ? "Installing" : "Uninstalled"
}

export function statusColor(status: AppStatus): "green" | "orange" | "grey" {
  if (status === "active") return "green"
  return status === "installing" ? "orange" : "grey"
}

export function permissionsLabel(permissions: readonly string[]): string {
  return permissions.length > 0 ? permissions.join(", ") : "None"
}

export function appVersionLabel(app: AppListItem): string {
  return app.appVersion ?? "—"
}

/** Prefers the API's own message (e.g. "no suspended webhook subscription") over the generic mapping. */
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
