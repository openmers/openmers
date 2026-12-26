import { applyDraft, draftOfUpdate, reviewDraft, type StoreAppCtx } from "@openmers/core"
import { problemsOf } from "./problemsOf"

/**
 * Brings a live app to the version the store has now. It goes live at once when it asks for nothing new; otherwise,
 * or when something keeps it from working here, it waits as a draft (`version: null`). NULL: nothing new.
 */
export async function updateFromStore(
  ctx: StoreAppCtx,
  input: { key: string; unattended?: boolean },
): Promise<{ draft: string; version: number | null } | null> {
  const found = await draftOfUpdate(ctx, input, fetch)
  if (!found) return null
  const { publicId } = found
  const waits = { draft: publicId, version: null }
  const review = await reviewDraft(ctx, publicId)
  const { draft, outdated, moreRights } = review
  // `revision`: someone here changed the files, so they are no longer the approved ones
  if (outdated || draft.revision > 0 || moreRights === null || moreRights.length > 0) return waits
  if ((await problemsOf(ctx.platform, review)).length > 0) return waits
  const { version } = await applyDraft(ctx, {
    publicId,
    revision: draft.revision,
    passOnFailure: draft.app.passOnFailure,
    sameOwner: true,
  })
  return { draft: publicId, version }
}
