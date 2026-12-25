import { type AppIconChoice, DEFAULT_APP_ICON } from "@openmers/contract/appIcon"
import { type StoreAppSource, storeAppDrafts, storeApps, storeAppVersions } from "@openmers/db"
import { and, asc, desc, eq, ne, sql } from "drizzle-orm"
import { affected, type Platform } from "../../platform"
import { auditStatement } from "../audit"
import { healthOf, type StoreAppHealth } from "./health"
import type { StoreAppManifest } from "./manifest"
import { type StoreAppCtx, StoreAppError } from "./types"

export type StoreAppSummary = {
  key: string
  name: string
  icon: AppIconChoice
  enabled: boolean
  currentVersion: number | null
  description: string
  permissions: string[]
  hasPage: boolean
  health: StoreAppHealth
  /** Where the live version came from; NULL for one written here or uploaded. */
  source: StoreAppSource | null
  /** The draft that became the live version: what a person read before it went live. */
  liveDraft: string | null
  drafts: { id: string; updatedAt: number; source: StoreAppSource | null }[]
}

/** Every app that is live or being drafted, oldest first. */
export async function listStoreApps(
  p: Pick<Platform, "db">,
  now: number,
): Promise<StoreAppSummary[]> {
  const rows = await p.db
    .select({
      app: storeApps,
      manifest: storeAppVersions.manifest,
      since: storeAppVersions.createdAt,
    })
    .from(storeApps)
    .leftJoin(
      storeAppVersions,
      and(
        eq(storeAppVersions.appId, storeApps.id),
        eq(storeAppVersions.number, storeApps.currentVersion),
      ),
    )
    .orderBy(asc(storeApps.id))
  const drafts = await p.db
    .select({
      id: storeAppDrafts.publicId,
      appId: storeAppDrafts.appId,
      status: storeAppDrafts.status,
      updatedAt: storeAppDrafts.updatedAt,
      source: storeAppDrafts.source,
    })
    .from(storeAppDrafts)
    .where(ne(storeAppDrafts.status, "discarded"))
    .orderBy(desc(storeAppDrafts.updatedAt), desc(storeAppDrafts.id))
  return (
    rows
      .map(({ app, manifest, since }) => {
        const live = manifest as StoreAppManifest | null
        const own = drafts.filter((draft) => draft.appId === app.id)
        const applied = own.find((draft) => draft.status === "applied")
        return {
          key: app.key,
          name: app.name,
          icon: live?.icon ?? DEFAULT_APP_ICON,
          enabled: app.enabled,
          currentVersion: app.currentVersion,
          description: live?.description ?? "",
          permissions: live?.permissions ?? [],
          hasPage: live?.page !== undefined,
          health: healthOf(app, live && since !== null ? { manifest: live, since } : null, now),
          source: applied?.source ?? null,
          liveDraft: applied?.id ?? null,
          drafts: own
            .filter((draft) => draft.status === "open")
            .map(({ id, updatedAt, source }) => ({ id, updatedAt, source })),
        }
      })
      // a discarded first draft leaves an app that never was
      .filter((app) => app.currentVersion !== null || app.drafts.length > 0)
  )
}

export async function listStoreAppVersions(p: Pick<Platform, "db">, key: string) {
  return p.db
    .select({
      number: storeAppVersions.number,
      createdAt: storeAppVersions.createdAt,
      appliedByAdminId: storeAppVersions.appliedByAdminId,
    })
    .from(storeAppVersions)
    .innerJoin(storeApps, eq(storeApps.id, storeAppVersions.appId))
    .where(eq(storeApps.key, key))
    .orderBy(desc(storeAppVersions.number))
}

/** Pauses an app (no page, events or schedules) or lets it run again; its data stays. */
export async function setStoreAppEnabled(
  ctx: StoreAppCtx,
  input: { key: string; enabled: boolean },
): Promise<void> {
  const { db } = ctx.platform
  const result = await ctx.platform.atomic([
    db
      .update(storeApps)
      .set({
        enabled: input.enabled,
        updatedAt: ctx.now,
        // a person looked at it: what stopped it gets another chance
        ...(input.enabled ? { failures: 0, lastError: null, alertedAt: null } : {}),
      })
      .where(eq(storeApps.key, input.key))
      .toSQL(),
    auditStatement(
      db,
      {
        actor: ctx.actor,
        action: input.enabled ? "storeApps:enable" : "storeApps:pause",
        entityType: "store_app",
        entityPublicId: input.key,
        requestId: ctx.requestId,
      },
      ctx.now,
      sql`EXISTS (SELECT 1 FROM "store_apps" WHERE "key" = ${input.key})`,
    ),
  ])
  if (!affected(result, 0)) throw new StoreAppError("NOT_FOUND", `no app ${input.key}`)
}
