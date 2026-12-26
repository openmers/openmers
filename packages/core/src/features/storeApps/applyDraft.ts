import { storeAppDrafts, storeApps, storeAppVersions } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { affected, guardedInsertStatement, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { loadDraft, saveFiles, versionFiles } from "./drafts"
import { readFiles } from "./files"
import { MANIFEST_FILE, parseManifest } from "./manifest"
import { type FileMap, type StoreAppCtx, StoreAppError } from "./types"

async function ownerOf(ctx: StoreAppCtx, app: { id: number; currentVersion: number | null }) {
  const [live] = await ctx.platform.db
    .select({ owner: storeAppVersions.appliedByAdminId })
    .from(storeAppVersions)
    .where(
      and(eq(storeAppVersions.appId, app.id), eq(storeAppVersions.number, app.currentVersion ?? 0)),
    )
  return live?.owner ?? null
}

/**
 * Makes the reviewed draft the live version, in one `atomic()`. `revision` is the one the person saw:
 * a later edit, or another version applied meanwhile, refuses the whole step. Trial data is dropped.
 * `sameOwner`: its unattended runs go on in the name of whoever applied the live version.
 */
export async function applyDraft(
  ctx: StoreAppCtx,
  input: { publicId: string; revision: number; passOnFailure?: boolean; sameOwner?: boolean },
): Promise<{ version: number }> {
  const draft = await loadDraft(ctx, input.publicId)
  const { app } = draft
  if (app.currentVersion !== draft.baseVersion) {
    throw new StoreAppError("CONFLICT", "a newer version is live; move the draft onto it first")
  }
  const texts = await readFiles(ctx.platform, draft.files)
  const manifest = parseManifest(texts[MANIFEST_FILE] ?? "", Object.keys(texts))
  const passOnFailure = manifest.checkout?.rule !== undefined && input.passOnFailure === true
  const version = (app.currentVersion ?? 0) + 1
  const actor = ctx.actor.type === "admin" ? ctx.actor.id : null
  const appliedByAdminId = input.sameOwner ? await ownerOf(ctx, app) : actor
  const reviewed = sql`EXISTS (SELECT 1 FROM "store_app_drafts" WHERE "id" = ${draft.id}
    AND "status" = 'open' AND "revision" = ${input.revision})
    AND EXISTS (SELECT 1 FROM "store_apps" WHERE "id" = ${app.id}
      AND "current_version" IS ${draft.baseVersion})`
  const { db } = ctx.platform
  const result = await ctx.platform.atomic([
    // first, on the state everything else changes
    auditStatement(
      db,
      {
        actor: ctx.actor,
        action: "storeApps:apply",
        entityType: "store_app",
        entityPublicId: app.key,
        requestId: ctx.requestId,
        before: { version: app.currentVersion },
        after: { version, permissions: manifest.permissions, passOnFailure },
      },
      ctx.now,
      reviewed,
    ),
    guardedInsertStatement(
      storeAppVersions,
      {
        appId: app.id,
        number: version,
        files: draft.files,
        manifest,
        appliedByAdminId,
        createdAt: ctx.now,
      },
      reviewed,
    ),
    sqlStatement(sql`UPDATE "store_apps" SET "current_version" = ${version},
      "name" = ${manifest.name}, "pass_on_failure" = ${passOnFailure ? 1 : 0},
      "failures" = 0, "last_error" = NULL, "alerted_at" = NULL, "updated_at" = ${ctx.now} WHERE "id" = ${app.id} AND ${reviewed}`),
    db
      .update(storeAppDrafts)
      .set({ status: "applied", updatedAt: ctx.now })
      .where(
        and(
          eq(storeAppDrafts.id, draft.id),
          eq(storeAppDrafts.status, "open"),
          eq(storeAppDrafts.revision, input.revision),
          sql`EXISTS (SELECT 1 FROM ${storeApps} WHERE ${storeApps.id} = ${app.id}
            AND ${storeApps.currentVersion} = ${version})`,
        ),
      )
      .toSQL(),
    sqlStatement(sql`DELETE FROM "store_app_records" WHERE "draft_id" = ${draft.id}
      AND EXISTS (SELECT 1 FROM "store_app_drafts" WHERE "id" = ${draft.id} AND "status" = 'applied')`),
  ])
  if (!affected(result, 1)) {
    throw new StoreAppError("CONFLICT", "the draft changed after it was reviewed; review it again")
  }
  return { version }
}

/**
 * Moves a draft onto the version that is live now. A file only one side changed is taken from that
 * side; where both did, the draft keeps its own and the name comes back in `conflicts`.
 */
export async function rebaseDraft(
  ctx: StoreAppCtx,
  publicId: string,
): Promise<{ conflicts: string[] }> {
  const draft = await loadDraft(ctx, publicId)
  const live = draft.app.currentVersion
  if (live === null || live === draft.baseVersion) return { conflicts: [] }
  const base =
    draft.baseVersion === null ? {} : await versionFiles(ctx, draft.app.id, draft.baseVersion)
  const theirs = await versionFiles(ctx, draft.app.id, live)
  const files: FileMap = {}
  const conflicts: string[] = []
  for (const name of new Set([...Object.keys(theirs), ...Object.keys(draft.files)])) {
    const mine = draft.files[name]
    const untouched = mine === base[name]
    const hash = untouched ? theirs[name] : mine
    if (!untouched && theirs[name] !== base[name] && theirs[name] !== mine) conflicts.push(name)
    if (hash !== undefined) files[name] = hash
  }
  await saveFiles(ctx, draft, files, live, [])
  return { conflicts }
}
