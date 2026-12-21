import { ANONYMOUS_ACTOR, type CtxActor } from "../../../ctx"
import type { Platform } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../account/auditActor"
import { CustomerError } from "../types"
import {
  dedupeStatements,
  mergeGuard,
  profileStatements,
  repointStatements,
} from "./mergeStatements"
import { inspectMerge, OPEN_RESERVATION_BLOCKER } from "./previewMerge"
import type { MergePreview, MergePreviewInput, MergeRowCounts } from "./types"

export type MergeCustomersInput = MergePreviewInput & {
  /** Request clock; defaults to `Date.now()` when called outside a request context. */
  now?: number
  requestId?: string
  actor?: CtxActor
}

/**
 * Irreversible customer merge (`11-musteriler` §8, roadmap 24.12). The preview's validation runs first
 * (channel scope, anonymized/merged/same-customer errors); a blocker refuses (`refuseBlocked`). Then one
 * guarded `atomic()` batch moves everything to the keeper and marks the source `merged_into` + `disabled`.
 * The source row is never deleted (historic orders, legal retention); its stored payment methods stay on it,
 * since provider tokens are bound to the provider-side profile they were created for. No customer stats read
 * model is written anywhere yet, so there is nothing to recompute.
 */
export async function mergeCustomers(
  platform: Pick<Platform, "db" | "batch" | "atomic">,
  input: MergeCustomersInput,
): Promise<{ counts: MergeRowCounts }> {
  const now = input.now ?? Date.now()
  const db = platform.db
  const { preview, ...ids } = await inspectMerge(platform, input, now)
  refuseBlocked(preview)

  const ok = mergeGuard(ids, now)
  const profile = profileStatements(db, ids, ok, now)
  const repoint = repointStatements(db, ids, ok)
  const dedupe = dedupeStatements(db, ids, ok)
  // The audit row goes first, guarded on the pre-state (`ok`): a post-state guard would also match
  // when a concurrent identical merge already marked the source, writing a phantom audit row.
  const markIndex = 1 + repoint.length + dedupe.length + profile.markIndex

  const result = await platform.atomic([
    auditStatement(
      db,
      {
        actor: auditActorOf(input.actor ?? ANONYMOUS_ACTOR),
        action: "customers:merge",
        entityType: "customer",
        entityPublicId: input.keepPublicId,
        channelId: input.channelId,
        after: { mergedFrom: input.mergePublicId, moved: preview.counts },
        requestId: input.requestId,
      },
      now,
      ok,
    ),
    ...repoint,
    ...dedupe,
    ...profile.stmts,
  ])

  if ((result[markIndex] ?? 0) === 0) {
    // Lost a race: re-validate for the precise error, otherwise report a generic conflict.
    refuseBlocked((await inspectMerge(platform, input, now)).preview)
    throw new CustomerError("CONFLICT", "customers changed during the merge; retry")
  }
  return { counts: preview.counts }
}

/** An open reservation refuses with `MERGE_BLOCKED`; any other blocker is a limit (`LIMIT_EXCEEDED`). */
function refuseBlocked(preview: MergePreview): void {
  if (preview.canMerge) return
  const message = preview.blockers.join(", ")
  if (preview.blockers.includes(OPEN_RESERVATION_BLOCKER)) {
    throw new CustomerError("MERGE_BLOCKED", `customer has an open checkout payment: ${message}`)
  }
  throw new CustomerError("LIMIT_EXCEEDED", message)
}
