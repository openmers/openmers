import type { CodeResult, DraftReview } from "@openmers/core"
import { draftProblems } from "./compile"

export function reviewView(review: DraftReview) {
  const { draft, manifest } = review
  return {
    id: draft.publicId,
    app: { key: draft.app.key, name: manifest?.name ?? draft.app.name },
    status: draft.status,
    revision: draft.revision,
    liveVersion: draft.app.currentVersion,
    outdated: review.outdated,
    problems: draftProblems(review),
    files: Object.entries(review.files).map(([name, text]) => ({
      name,
      bytes: new TextEncoder().encode(text).length,
    })),
    changes: review.changes,
    permissions: review.permissions,
    functions: Object.keys(manifest?.functions ?? {}),
    events: manifest?.events ?? [],
    schedules: manifest?.schedules ?? [],
    hasPage: manifest?.page !== undefined,
  }
}

export const resultView = (result: CodeResult) => ({
  ok: result.ok,
  output: result.ok ? result.output : null,
  error: result.ok ? null : result.error,
  message: result.ok ? null : result.message,
  logs: result.logs,
})
