import { storeApps, storeAppVersions } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { Platform } from "../../platform"
import { loadDraft } from "./drafts"
import { readFiles } from "./files"
import { MANIFEST_FILE, parseManifest, type StoreAppManifest } from "./manifest"
import { type FileMap, StoreAppError } from "./types"

/** What is needed to run an app: its live version, or a draft that is being tried. */
export type StoreAppCode = {
  appId: number
  key: string
  /** 0 for the live version. */
  draftId: number
  manifest: StoreAppManifest
  files: Record<string, string>
  /** Of the draft; NULL for the live version. */
  revision: number | null
  /** Who applied the live version; the app never does more in the shop than this person may. */
  appliedByAdminId: number | null
}

async function assemble(
  p: Pick<Platform, "db">,
  app: { id: number; key: string },
  source: Pick<StoreAppCode, "draftId" | "revision" | "appliedByAdminId"> & { files: FileMap },
): Promise<StoreAppCode> {
  const files = await readFiles(p, source.files)
  const manifest = parseManifest(files[MANIFEST_FILE] ?? "", Object.keys(files))
  return { ...source, appId: app.id, key: app.key, manifest, files }
}

export async function loadLiveCode(p: Pick<Platform, "db">, key: string): Promise<StoreAppCode> {
  const [row] = await p.db
    .select({ app: storeApps, version: storeAppVersions })
    .from(storeApps)
    .innerJoin(
      storeAppVersions,
      and(
        eq(storeAppVersions.appId, storeApps.id),
        eq(storeAppVersions.number, storeApps.currentVersion),
      ),
    )
    .where(and(eq(storeApps.key, key), eq(storeApps.enabled, true)))
    .limit(1)
  if (!row) throw new StoreAppError("NOT_FOUND", `no live app ${key}`)
  return assemble(p, row.app, {
    files: row.version.files,
    draftId: 0,
    revision: null,
    appliedByAdminId: row.version.appliedByAdminId,
  })
}

export async function loadDraftCode(
  p: Pick<Platform, "db" | "atomic">,
  publicId: string,
): Promise<StoreAppCode> {
  const draft = await loadDraft({ platform: p }, publicId)
  if (draft.status !== "open") throw new StoreAppError("CONFLICT", "the draft is closed")
  return assemble(p, draft.app, {
    files: draft.files,
    draftId: draft.id,
    revision: draft.revision,
    appliedByAdminId: null,
  })
}
