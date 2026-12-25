import { RpcError } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** What went wrong with a repository, in the words of the admin. */
export function githubErrorMessage(error: unknown): string {
  switch (error instanceof RpcError ? error.code : null) {
    case "NOT_FOUND":
      return m.github_not_found()
    case "TAKEN":
      return m.github_key_taken()
    case "UNREACHABLE":
      return m.github_no_answer()
    default:
      return toApiError(error).message
  }
}
