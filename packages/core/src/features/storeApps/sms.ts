import { storeAppRecords, storeApps, storeAppVersions } from "@openmers/db"
import { and, asc, eq, isNull, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import type { StoreAppManifest } from "./manifest"
import { putRecord, type RecordScope, removeRecord } from "./records"

/** Not a name `app.json` can list, so only `setSmsReady` writes it. */
const READY = "#sms"

export type SmsApp = { key: string; manifest: StoreAppManifest }

/** The app says whether it is set up; until then the shop sends its messages another way, or none. */
export const setSmsReady = (scope: RecordScope, ready: boolean): Promise<void> =>
  ready
    ? putRecord(scope, { type: READY, key: READY, data: true })
    : removeRecord(scope, READY, READY)

/** The live app that sends the shop's text messages; the first one that is set up. */
export async function smsApp(p: Pick<Platform, "db">): Promise<SmsApp | null> {
  const [row] = await p.db
    .select({ key: storeApps.key, manifest: storeAppVersions.manifest })
    .from(storeApps)
    .innerJoin(
      storeAppVersions,
      and(
        eq(storeAppVersions.appId, storeApps.id),
        eq(storeAppVersions.number, storeApps.currentVersion),
      ),
    )
    .innerJoin(
      storeAppRecords,
      and(
        eq(storeAppRecords.appId, storeApps.id),
        eq(storeAppRecords.draftId, 0),
        eq(storeAppRecords.type, READY),
        isNull(storeAppRecords.expiresAt),
      ),
    )
    .where(
      and(
        eq(storeApps.enabled, true),
        sql`json_extract(${storeAppVersions.manifest}, '$.sms.send') IS NOT NULL`,
      ),
    )
    .orderBy(asc(storeApps.id))
    .limit(1)
  // checked by `parseManifest` before it was stored
  return row ? { key: row.key, manifest: row.manifest as StoreAppManifest } : null
}
