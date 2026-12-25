import type { CatalogApp } from "@openmers/contract/appCatalog"
import { storeAppDrafts, storeApps } from "@openmers/db"
import { and, desc, eq } from "drizzle-orm"
import type { Platform } from "../../platform"
import { readCatalog, readCatalogFiles } from "./appStore"
import { createDraft, discardDraft } from "./drafts"
import { type StoreAppCtx, StoreAppError } from "./types"

type Db = Pick<Platform, "db">

/**
 * What the live version is in the app store. NULL once a version written here or uploaded went live after it: such an
 * app is its owner's own, and no update is offered that would undo their work.
 */
async function sourceOf(p: Db, appId: number) {
  const [row] = await p.db
    .select({ source: storeAppDrafts.source })
    .from(storeAppDrafts)
    .where(and(eq(storeAppDrafts.appId, appId), eq(storeAppDrafts.status, "applied")))
    .orderBy(desc(storeAppDrafts.updatedAt), desc(storeAppDrafts.id))
    .limit(1)
  return row?.source ?? null
}

const appByKey = async (p: Db, key: string) =>
  (await p.db.select().from(storeApps).where(eq(storeApps.key, key)).limit(1))[0]

const withdrawn = ({ name, withdrawn }: CatalogApp) =>
  `${name} was taken out of the app store: ${withdrawn}`

const openDraft = async (ctx: StoreAppCtx, key: string, app: CatalogApp, load: typeof fetch) =>
  createDraft(ctx, {
    key,
    name: app.name,
    files: await readCatalogFiles(app, load),
    source: { app: app.key, version: app.version, publisher: app.publisher, digest: app.digest },
  })

/** The app's own key, or the next free one when an app of the shop's own has it. */
async function keyFor(p: Db, wanted: string): Promise<string> {
  for (let n = 1; ; n++) {
    const key = n === 1 ? wanted : `${wanted.slice(0, 36)}-${n}`
    const app = await appByKey(p, key)
    if (!app) return key
    if (app.currentVersion !== null) {
      if ((await sourceOf(p, app.id))?.app === wanted) return key
      continue
    }
    const open = await p.db
      .select({ source: storeAppDrafts.source })
      .from(storeAppDrafts)
      .where(and(eq(storeAppDrafts.appId, app.id), eq(storeAppDrafts.status, "open")))
    if (open.every(({ source }) => source?.app === wanted)) return key
  }
}

/** Opens a draft with the approved files of an app of the store. */
export async function draftFromStore(
  ctx: StoreAppCtx,
  input: { app: string },
  load: typeof fetch,
): Promise<{ publicId: string }> {
  const app = (await readCatalog(load)).find(({ key }) => key === input.app)
  if (!app) throw new StoreAppError("NOT_FOUND", `the app store has no ${input.app}`)
  if (app.withdrawn) throw new StoreAppError("INVALID_INPUT", withdrawn(app))
  const [waiting] = await ctx.platform.db
    .select({ publicId: storeAppDrafts.publicId, source: storeAppDrafts.source })
    .from(storeAppDrafts)
    .innerJoin(storeApps, eq(storeApps.id, storeAppDrafts.appId))
    .where(and(eq(storeAppDrafts.status, "open"), eq(storeAppDrafts.revision, 0)))
    .orderBy(desc(storeAppDrafts.id))
    .then((rows) => rows.filter(({ source }) => source?.digest === app.digest))
  if (waiting) return { publicId: waiting.publicId }
  return openDraft(ctx, await keyFor(ctx.platform, app.key), app, load)
}

/**
 * Opens a draft when the store has a newer version of a live app, in place of an older one nobody touched. NULL: nothing
 * new. Unattended, a version someone discarded is not offered again.
 */
export async function draftOfUpdate(
  ctx: StoreAppCtx,
  input: { key: string; unattended?: boolean },
  load: typeof fetch,
): Promise<{ publicId: string } | null> {
  const app = await appByKey(ctx.platform, input.key)
  const source = app && app.currentVersion !== null ? await sourceOf(ctx.platform, app.id) : null
  if (!app || !source) {
    if (input.unattended) return null
    throw new StoreAppError("INVALID_INPUT", `${input.key} does not come from the app store`)
  }
  const now = (await readCatalog(load)).find(({ key }) => key === source.app)
  if (!now || now.withdrawn) {
    if (input.unattended) return null
    const gone = now ? withdrawn(now) : `the app store has no ${source.app}`
    throw new StoreAppError(now ? "INVALID_INPUT" : "NOT_FOUND", gone)
  }
  if (now.digest === source.digest) return null
  const drafts = (
    await ctx.platform.db
      .select()
      .from(storeAppDrafts)
      .where(eq(storeAppDrafts.appId, app.id))
      .orderBy(desc(storeAppDrafts.id))
  ).filter((draft) => draft.source?.app === source.app)
  const known = drafts.find((draft) => draft.source?.digest === now.digest)
  if (known?.status === "open") return { publicId: known.publicId }
  if (known?.status === "discarded" && input.unattended) return null
  const created = await openDraft(ctx, input.key, now, load)
  for (const old of drafts) {
    if (old.status === "open" && old.revision === 0) await discardDraft(ctx, old.publicId)
  }
  return created
}

/** Why a live app should no longer be used, when the store has withdrawn it; NULL also while the store is silent. */
export async function withdrawnReason(
  p: Db,
  key: string,
  load: typeof fetch,
): Promise<string | null> {
  const app = await appByKey(p, key)
  const source = app && (await sourceOf(p, app.id))
  if (!source) return null
  const now = (await readCatalog(load).catch(() => [])).find((entry) => entry.key === source.app)
  return now?.withdrawn ? withdrawn(now) : null
}
