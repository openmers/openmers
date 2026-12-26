import { type DraftRow, loadDraft, versionFiles } from "./drafts"
import { readFiles } from "./files"
import { MANIFEST_FILE, parseManifest, type StoreAppManifest } from "./manifest"
import { moreRights } from "./moreRights"
import { type FileMap, type StoreAppCtx, StoreAppError } from "./types"

export type FileChange = { name: string; before: string | null; after: string | null }

export type DraftReview = {
  draft: DraftRow
  /** NULL while `app.json` cannot be read; `problem` says why. */
  manifest: StoreAppManifest | null
  problem: string | null
  /** A newer version went live since the draft was opened. */
  outdated: boolean
  changes: FileChange[]
  permissions: { added: string[]; removed: string[]; kept: string[] }
  /** What it may do that the live version may not; NULL without a live version to compare with. */
  moreRights: string[] | null
  files: Record<string, string>
}

type P = Pick<StoreAppCtx, "platform">

function readManifest(files: Record<string, string>) {
  try {
    const manifest = parseManifest(files[MANIFEST_FILE] ?? "", Object.keys(files))
    return { manifest, problem: null }
  } catch (error) {
    if (!(error instanceof StoreAppError)) throw error
    return { manifest: null, problem: error.message }
  }
}

/**
 * What applying the draft would change, against the version that is live now. Taken from the files
 * alone, so it does not depend on what whoever wrote them says about them. For a draft that was applied
 * it is what it changed then.
 */
export async function reviewDraft(ctx: P, publicId: string): Promise<DraftReview> {
  const draft = await loadDraft(ctx, publicId)
  const live = draft.app.currentVersion
  const against = draft.status === "applied" ? draft.baseVersion : live
  const liveMap: FileMap = against === null ? {} : await versionFiles(ctx, draft.app.id, against)
  const [before, files] = await Promise.all([
    readFiles(ctx.platform, liveMap),
    readFiles(ctx.platform, draft.files),
  ])
  const names = [...new Set([...Object.keys(before), ...Object.keys(files)])].sort()
  const { manifest, problem } = readManifest(files)
  const old = readManifest(before).manifest
  const had = old?.permissions ?? []
  // an unreadable manifest says nothing about rights; `problem` keeps it from being applied
  const asks = manifest?.permissions ?? had
  return {
    draft,
    manifest,
    problem,
    outdated: live !== draft.baseVersion,
    changes: names
      .filter((name) => before[name] !== files[name])
      .map((name) => ({ name, before: before[name] ?? null, after: files[name] ?? null })),
    permissions: {
      added: asks.filter((permission) => !had.includes(permission)),
      removed: had.filter((permission) => !asks.includes(permission)),
      kept: asks.filter((permission) => had.includes(permission)),
    },
    moreRights: old && manifest ? moreRights(old, manifest) : null,
    files,
  }
}
