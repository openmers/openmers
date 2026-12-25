import {
  applyDraft,
  createDraft,
  discardDraft,
  editDraft,
  loadDraft,
  parseManifest,
} from "@openmers/core"
import { adminUsers, storeApps } from "@openmers/db"
import { asc, eq } from "drizzle-orm"
import { serviceProblems } from "../admin/storeApps/services"
import type { NodePlatform } from "../platform/node"

/**
 * Makes the files of a folder the live version of an app in the shop of this computer, as if its owner had uploaded
 * and applied them. Answers `null` when they are live already.
 */
export async function pushFolder(
  platform: NodePlatform,
  key: string,
  files: Record<string, string>,
  now: number,
): Promise<{ version: number; missing: string[] } | null> {
  const [owner] = await platform.db
    .select({ id: adminUsers.id })
    .from(adminUsers)
    .where(eq(adminUsers.status, "active"))
    .orderBy(asc(adminUsers.id))
    .limit(1)
  if (!owner) throw new Error("the shop has no owner yet: open /admin and create the account first")
  const ctx = { platform, now, actor: { type: "admin" as const, id: owner.id } }
  const [app] = await platform.db.select().from(storeApps).where(eq(storeApps.key, key)).limit(1)
  const isNew = (app?.currentVersion ?? null) === null
  const { publicId } = await createDraft(ctx, isNew ? { key, files } : { key })
  let revision = 0
  if (!isNew) {
    const before = (await loadDraft(ctx, publicId)).files
    const gone = Object.keys(before).filter((name) => !Object.hasOwn(files, name))
    const changes = { ...files, ...Object.fromEntries(gone.map((name) => [name, null])) }
    revision = (await editDraft(ctx, { publicId, files: changes })).revision
    const after = (await loadDraft(ctx, publicId)).files
    const names = Object.keys({ ...before, ...after })
    if (names.every((name) => before[name] === after[name])) {
      await discardDraft(ctx, publicId)
      return null
    }
  }
  const { version } = await applyDraft(ctx, { publicId, revision })
  const manifest = parseManifest(files["app.json"] ?? "", Object.keys(files))
  return { version, missing: await serviceProblems(platform, manifest) }
}
