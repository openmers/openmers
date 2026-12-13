import type { ContractClient, contract } from "@openmers/contract"
import { RpcError } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

type Client = ContractClient<typeof contract>
type BaseAppListItem = Awaited<ReturnType<Client["admin"]["apps"]["list"]>>["items"][number]

/** The API may report webhook suspension under either field while the contract catches up. */
export type AppListItem = BaseAppListItem & {
  webhooksSuspended?: boolean | null
  webhooksSuspendedAt?: number | null
}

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

/** Suspended when the API exposes either the boolean or the suspension timestamp. */
export function isWebhooksSuspended(app: AppListItem): boolean {
  return app.webhooksSuspended === true || (app.webhooksSuspendedAt ?? null) !== null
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
