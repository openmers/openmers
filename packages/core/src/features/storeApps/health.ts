import { storeApps, storeAppVersions } from "@openmers/db"
import { and, eq, isNotNull, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { enqueueStatement } from "../outbox"
import { readFiles } from "./files"
import type { StoreAppManifest } from "./manifest"

/** One failure may pass by itself; the second in a row is told to the owners. */
const ALERT_AFTER = 2
/** From here on events and schedules no longer start the app, so it stops filling the queue. */
export const STOP_AFTER = 10
const HOUR = 3_600_000
const UNUSED_AFTER = 60 * 24 * HOUR

/** Outbox topic: the owners get a mail about an app that keeps failing. */
export const STORE_APP_FAILING = "storeApp.failing"

type P = Pick<Platform, "db" | "atomic">

/** A run nobody watched went well. `kind: "check"` is the daily check, which does not count as use. */
export async function noteGoodRun(
  p: P,
  input: { key: string; kind: "run" | "check" },
  now: number,
): Promise<void> {
  const well = sql`"failures" = 0, "last_error" = NULL, "alerted_at" = NULL`
  await p.atomic([
    input.kind === "check"
      ? // a stopped app waits for a person: what stopped it was not this check
        sqlStatement(sql`UPDATE "store_apps" SET ${well}
          WHERE "key" = ${input.key} AND "failures" BETWEEN 1 AND ${STOP_AFTER - 1}`)
      : sqlStatement(sql`UPDATE "store_apps" SET ${well}, "last_used_at" = ${now}
          WHERE "key" = ${input.key}
            AND ("failures" > 0 OR coalesce("last_used_at", 0) < ${now - HOUR})`),
  ])
}

/** Whether `noteGoodRun` has anything to write, so that a visitor need not wait for it. */
export const isWorthNoting = (
  { failures, lastUsedAt }: { failures: number; lastUsedAt: number | null },
  now: number,
): boolean => failures > 0 || (lastUsedAt ?? 0) < now - HOUR

/** A run nobody watched failed. `critical`: it can hold up orders, so the owners hear of it at once. */
export async function noteFailedRun(
  p: P,
  input: { key: string; error: string; channelId: number; critical?: boolean },
  now: number,
): Promise<void> {
  const due = sql`"key" = ${input.key} AND "alerted_at" IS NULL
    AND "failures" >= ${input.critical ? 1 : ALERT_AFTER}`
  await p.atomic([
    sqlStatement(sql`UPDATE "store_apps" SET "failures" = "failures" + 1,
      "last_error" = ${input.error.slice(0, 500)} WHERE "key" = ${input.key}`),
    enqueueStatement(
      p.db,
      {
        kind: "event",
        event: STORE_APP_FAILING,
        payload: { app: input.key, channel: input.channelId },
      },
      now,
      sql`EXISTS (SELECT 1 FROM "store_apps" WHERE ${due})`,
    ),
    sqlStatement(sql`UPDATE "store_apps" SET "alerted_at" = ${now} WHERE ${due}`),
  ])
}

export type StoreAppHealth = {
  state: "ok" | "failing" | "stopped"
  error: string | null
  /** Live for a long time and nobody and nothing used it. */
  unused: boolean
}

export function healthOf(
  app: Pick<typeof storeApps.$inferSelect, "failures" | "lastError" | "lastUsedAt">,
  live: { manifest: StoreAppManifest; since: number } | null,
  now: number,
): StoreAppHealth {
  const state = app.failures === 0 ? "ok" : app.failures < STOP_AFTER ? "failing" : "stopped"
  // buyers fill in its fields without the app running
  const asked = (live?.manifest.checkout?.fields.length ?? 0) > 0
  const since = Math.max(live?.since ?? now, app.lastUsedAt ?? 0)
  return { state, error: app.lastError, unused: !asked && now - since > UNUSED_AFTER }
}

/**
 * Files of every live app, for a check by another version of the shop: it reads only columns that were
 * there from the start, so the database need not be updated yet.
 */
export async function liveAppFiles(
  p: Pick<Platform, "db">,
): Promise<{ key: string; files: Record<string, string> }[]> {
  const rows = await p.db
    .select({ key: storeApps.key, files: storeAppVersions.files })
    .from(storeApps)
    .innerJoin(
      storeAppVersions,
      and(
        eq(storeAppVersions.appId, storeApps.id),
        eq(storeAppVersions.number, storeApps.currentVersion),
      ),
    )
    .where(and(isNotNull(storeApps.currentVersion), eq(storeApps.enabled, true)))
  return Promise.all(
    rows.map(async ({ key, files }) => ({ key, files: await readFiles(p, files) })),
  )
}
