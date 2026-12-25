import { RpcError } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** What went wrong with the app store, in the words of the admin. */
export function appStoreError(error: unknown): string {
  const code = error instanceof RpcError ? error.code : null
  if (code === "UNREACHABLE") return m.app_store_silent()
  if (code === "NOT_FOUND") return m.app_store_gone()
  return toApiError(error).message
}
