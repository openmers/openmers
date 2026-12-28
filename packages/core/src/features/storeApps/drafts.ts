import { type StoreAppSource, storeAppDrafts, storeApps, storeAppVersions } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../platform"
import { newPublicId } from "../ids"
import { changeFiles } from "./files"
import { type FileMap, type StoreAppCtx, StoreAppError } from "./types"

const KEY = /^[a-z][a-z0-9-]{1,39}$/

export type DraftRow = {
  id: number
  publicId: string
  status: "open" | "applied" | "discarded"
  baseVersion: number | null
  files: FileMap
  revision: number
  source: StoreAppSource | null
  app: Pick<
    typeof storeApps.$inferSelect,
    "id" | "key" | "name" | "currentVersion" | "enabled" | "passOnFailure"
  >
}

export async function loadDraft(
  ctx: Pick<StoreAppCtx, "platform">,
  publicId: string,
): Promise<DraftRow> {
  const [row] = await ctx.platform.db
    .select({ draft: storeAppDrafts, app: storeApps })
    .from(storeAppDrafts)
    .innerJoin(storeApps, eq(storeApps.id, storeAppDrafts.appId))
    .where(eq(storeAppDrafts.publicId, publicId))
    .limit(1)
  if (!row) throw new StoreAppError("NOT_FOUND", `no draft ${publicId}`)
  return { ...row.draft, app: row.app }
}

export async function versionFiles(
  ctx: Pick<StoreAppCtx, "platform">,
  appId: number,
  number: number,
): Promise<FileMap> {
  const [row] = await ctx.platform.db
    .select({ files: storeAppVersions.files })
    .from(storeAppVersions)
    .where(and(eq(storeAppVersions.appId, appId), eq(storeAppVersions.number, number)))
    .limit(1)
  if (!row) throw new StoreAppError("NOT_FOUND", `no version ${number}`)
  return row.files
}

/**
 * Opens a draft: of a new app, of the live version, or with the files of an older `version`. Going
 * back is a draft like any other, so it is reviewed and applied the same way.
 */
export async function createDraft(
  ctx: StoreAppCtx,
  input: {
    key: string
    name?: string
    version?: number
    /** First files of a new app. */
    files?: Readonly<Record<string, string>>
    /** The files come from the app store; these also take the place of those of a live app. */
    source?: StoreAppSource
  },
): Promise<{ publicId: string }> {
  const { db } = ctx.platform
  if (!KEY.test(input.key)) {
    throw new StoreAppError("INVALID_INPUT", "the app key needs 2-40 of a-z, 0-9 and dashes")
  }
  await ctx.platform.atomic([
    db
      .insert(storeApps)
      .values({
        key: input.key,
        name: input.name?.trim() || input.key,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      })
      .onConflictDoNothing()
      .toSQL(),
  ])
  const [app] = await db.select().from(storeApps).where(eq(storeApps.key, input.key)).limit(1)
  if (!app) throw new StoreAppError("NOT_FOUND", `no app ${input.key}`)
  if (input.files && !input.source && app.currentVersion !== null) {
    throw new StoreAppError("INVALID_INPUT", `there is an app ${input.key} already; use a new key`)
  }
  const from = input.version ?? app.currentVersion
  const start = input.files
    ? await changeFiles(ctx.platform, {}, input.files, ctx.now)
    : { files: from === null ? {} : await versionFiles(ctx, app.id, from), store: [] }
  const publicId = newPublicId("sad_")
  await ctx.platform.atomic([
    db
      .insert(storeAppDrafts)
      .values({
        publicId,
        appId: app.id,
        baseVersion: app.currentVersion,
        files: start.files,
        source: input.source,
        status: "open",
        createdAt: ctx.now,
        updatedAt: ctx.now,
      })
      .toSQL(),
    ...start.store,
  ])
  return { publicId }
}

/** Writes or (`null`) removes files of an open draft; a parallel edit of the same draft is refused. */
export async function editDraft(
  ctx: StoreAppCtx,
  input: { publicId: string; files: Readonly<Record<string, string | null>> },
): Promise<{ revision: number }> {
  const draft = await loadDraft(ctx, input.publicId)
  if (draft.status !== "open") {
    throw new StoreAppError(
      "CONFLICT",
      `this draft is ${draft.status} already; create a new draft of the app and write there`,
    )
  }
  const { files, store } = await changeFiles(ctx.platform, draft.files, input.files, ctx.now)
  await saveFiles(ctx, draft, files, draft.baseVersion, store)
  return { revision: draft.revision + 1 }
}

export async function saveFiles(
  ctx: StoreAppCtx,
  draft: DraftRow,
  files: FileMap,
  baseVersion: number | null,
  store: Parameters<StoreAppCtx["platform"]["atomic"]>[0],
): Promise<void> {
  const result = await ctx.platform.atomic([
    ctx.platform.db
      .update(storeAppDrafts)
      .set({ files, baseVersion, revision: draft.revision + 1, updatedAt: ctx.now })
      .where(
        and(
          eq(storeAppDrafts.id, draft.id),
          eq(storeAppDrafts.status, "open"),
          eq(storeAppDrafts.revision, draft.revision),
        ),
      )
      .toSQL(),
    ...store,
  ])
  if (!affected(result, 0)) {
    throw new StoreAppError("CONFLICT", "the draft was changed or closed meanwhile; read it again")
  }
}

/** Closes a draft without applying it; its trial data goes with it. */
export async function discardDraft(ctx: StoreAppCtx, publicId: string): Promise<void> {
  const draft = await loadDraft(ctx, publicId)
  const result = await ctx.platform.atomic([
    ctx.platform.db
      .update(storeAppDrafts)
      .set({ status: "discarded", updatedAt: ctx.now })
      .where(and(eq(storeAppDrafts.id, draft.id), eq(storeAppDrafts.status, "open")))
      .toSQL(),
    sqlStatement(sql`DELETE FROM "store_app_records" WHERE "draft_id" = ${draft.id}`),
  ])
  if (!affected(result, 0)) throw new StoreAppError("CONFLICT", "the draft is already closed")
}
