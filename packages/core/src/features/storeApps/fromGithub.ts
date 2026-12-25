import { storeAppDrafts, storeApps } from "@openmers/db"
import { and, desc, eq } from "drizzle-orm"
import type { Platform } from "../../platform"
import { createDraft, discardDraft, versionFiles } from "./drafts"
import { changeFiles } from "./files"
import { keyOf, readAddress, readGithubApp } from "./github"
import { type FileMap, type StoreAppCtx, StoreAppError } from "./types"

type Db = Pick<Platform, "db">

/**
 * Where the live version came from. NULL once a version written here or uploaded went live after it: such an app
 * is its owner's own, and nothing from outside is offered for it any more.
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

/**
 * Opens a draft with the files of an app on GitHub. Taking the place of a live app that is not from there needs its
 * `key`, so a repository that happens to have the same name never does.
 */
export async function draftFromGithub(
  ctx: StoreAppCtx,
  input: { address: string; key?: string },
  load: typeof fetch,
): Promise<{ publicId: string }> {
  const place = readAddress(input.address)
  const key = input.key ?? keyOf(place)
  const app = await appByKey(ctx.platform, key)
  if (app && app.currentVersion !== null && !input.key) {
    const source = await sourceOf(ctx.platform, app.id)
    if (source?.repo !== place.repo || source.folder !== place.folder) {
      throw new StoreAppError(
        "TAKEN",
        `there is an app ${key} already; give another key, or this one to replace its files`,
      )
    }
  }
  return createDraft(ctx, { key, ...(await readGithubApp(place, load)) })
}

const sameFiles = (a: FileMap, b: FileMap) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([name, hash]) => b[name] === hash)

/**
 * Opens a draft when the repository of a live app has something new, in place of an older one nobody touched.
 * NULL: nothing new. Unattended, a commit someone discarded is not offered again.
 */
export async function draftOfUpdate(
  ctx: StoreAppCtx,
  input: { key: string; unattended?: boolean },
  load: typeof fetch,
): Promise<{ publicId: string } | null> {
  const app = await appByKey(ctx.platform, input.key)
  if (!app || app.currentVersion === null) {
    throw new StoreAppError("NOT_FOUND", `no live app ${input.key}`)
  }
  const place = await sourceOf(ctx.platform, app.id)
  if (!place) {
    if (input.unattended) return null
    throw new StoreAppError("INVALID_INPUT", `${input.key} does not come from GitHub`)
  }
  const { source, files } = await readGithubApp(place, load)
  const drafts = (
    await ctx.platform.db
      .select()
      .from(storeAppDrafts)
      .where(eq(storeAppDrafts.appId, app.id))
      .orderBy(desc(storeAppDrafts.id))
  ).filter((draft) => draft.source?.repo === source.repo && draft.source.folder === source.folder)
  const now = (await changeFiles(ctx.platform, {}, files, ctx.now)).files
  // only the newest: a repository that went back to earlier files has something new again
  const [last] = drafts
  const known =
    last && (last.source?.commit === source.commit || sameFiles(last.files, now)) ? last : null
  if (known?.status === "open") return { publicId: known.publicId }
  if (known && (known.status === "applied" || input.unattended)) return null
  if (sameFiles(await versionFiles(ctx, app.id, app.currentVersion), now)) return null
  const created = await createDraft(ctx, { key: input.key, files, source })
  for (const old of drafts) {
    if (old.status === "open" && old.revision === 0) await discardDraft(ctx, old.publicId)
  }
  return created
}
