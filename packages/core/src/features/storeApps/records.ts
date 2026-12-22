import { storeAppRecords } from "@openmers/db"
import { and, asc, eq, gt, gte, isNull, lt, or, type SQL, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import { affected, sqlStatement } from "../../platform"
import { StoreAppError } from "./types"

const MAX_RECORD_BYTES = 64 * 1024
const MAX_PAGE = 100

/** Whose data: an app's live records, or the ones a draft wrote while it was tried. */
export type RecordScope = {
  platform: Pick<Platform, "db" | "atomic">
  now: number
  appId: number
  /** 0 for live data. */
  draftId: number
}

export type AppRecord = { key: string; data: unknown; version: number; expiresAt: number | null }

const columns = {
  key: storeAppRecords.key,
  data: storeAppRecords.data,
  version: storeAppRecords.version,
  expiresAt: storeAppRecords.expiresAt,
}

/** A record past its end counts as absent everywhere. */
const live = (s: RecordScope, type: string): SQL | undefined =>
  and(
    eq(storeAppRecords.appId, s.appId),
    eq(storeAppRecords.draftId, s.draftId),
    eq(storeAppRecords.type, type),
    or(isNull(storeAppRecords.expiresAt), gt(storeAppRecords.expiresAt, s.now)),
  )

function encode(key: string, data: unknown): string {
  if (typeof key !== "string" || key.length < 1 || key.length > 200) {
    throw new StoreAppError("INVALID_INPUT", "a record key has 1-200 characters")
  }
  const json = JSON.stringify(data ?? null)
  if (new TextEncoder().encode(json).length > MAX_RECORD_BYTES) {
    throw new StoreAppError("INVALID_INPUT", `a record holds at most ${MAX_RECORD_BYTES} bytes`)
  }
  return json
}

export async function getRecord(
  s: RecordScope,
  type: string,
  key: string,
): Promise<AppRecord | null> {
  const [row] = await s.platform.db
    .select(columns)
    .from(storeAppRecords)
    .where(and(live(s, type), eq(storeAppRecords.key, key)))
    .limit(1)
  return row ?? null
}

/** Records in key order; `after` is the last key of the previous page. */
export async function listRecords(
  s: RecordScope,
  type: string,
  options: { prefix?: string; after?: string; limit?: number } = {},
): Promise<AppRecord[]> {
  const { prefix, after } = options
  return s.platform.db
    .select(columns)
    .from(storeAppRecords)
    .where(
      and(
        live(s, type),
        prefix ? gte(storeAppRecords.key, prefix) : undefined,
        // the highest code point closes the range, so the unique index serves it
        prefix ? lt(storeAppRecords.key, `${prefix}\u{10ffff}`) : undefined,
        after ? gt(storeAppRecords.key, after) : undefined,
      ),
    )
    .orderBy(asc(storeAppRecords.key))
    .limit(Math.min(Math.max(Math.trunc(options.limit ?? MAX_PAGE) || 1, 1), MAX_PAGE))
}

/** Insert, or replace the row that is there when `replace` holds; answers whether it was written. */
async function write(
  s: RecordScope,
  input: { type: string; key: string; data: unknown; expiresAt?: number | null; replace: SQL },
): Promise<boolean> {
  const json = encode(input.key, input.data)
  const result = await s.platform.atomic([
    sqlStatement(sql`INSERT INTO "store_app_records"
        ("app_id", "draft_id", "type", "key", "data", "version", "expires_at", "created_at", "updated_at")
      VALUES (${s.appId}, ${s.draftId}, ${input.type}, ${input.key}, ${json}, 1,
        ${input.expiresAt ?? null}, ${s.now}, ${s.now})
      ON CONFLICT ("app_id", "draft_id", "type", "key") DO UPDATE SET "data" = excluded."data",
        "version" = "store_app_records"."version" + 1, "expires_at" = excluded."expires_at",
        "updated_at" = excluded."updated_at"
      WHERE ${input.replace}`),
  ])
  return affected(result, 0)
}

/** Writes a record, whatever was there. */
export async function putRecord(
  s: RecordScope,
  input: { type: string; key: string; data: unknown; expiresAt?: number | null },
): Promise<void> {
  await write(s, { ...input, replace: sql`1 = 1` })
}

/**
 * Takes a key nobody holds: one of many callers at the same moment gets it, the others `TAKEN`. With
 * `expiresAt` the key is free again after that time (a slot held during checkout).
 */
export async function claimRecord(
  s: RecordScope,
  input: { type: string; key: string; data: unknown; expiresAt?: number | null },
): Promise<void> {
  const free = sql`"store_app_records"."expires_at" <= ${s.now}`
  if (!(await write(s, { ...input, replace: free }))) {
    throw new StoreAppError("TAKEN", `${input.type}/${input.key} is taken`)
  }
}

/** Changes a record only if it is still the version the caller read (a balance, a counter). */
export async function updateRecord(
  s: RecordScope,
  input: {
    type: string
    key: string
    data: unknown
    ifVersion: number
    /** Leave out to keep the current end. */
    expiresAt?: number | null
  },
): Promise<{ version: number }> {
  const json = encode(input.key, input.data)
  const end = input.expiresAt === undefined ? sql`"expires_at"` : sql`${input.expiresAt}`
  const result = await s.platform.atomic([
    sqlStatement(sql`UPDATE "store_app_records" SET "data" = ${json}, "version" = "version" + 1,
        "expires_at" = ${end}, "updated_at" = ${s.now}
      WHERE "app_id" = ${s.appId} AND "draft_id" = ${s.draftId} AND "type" = ${input.type}
        AND "key" = ${input.key} AND "version" = ${input.ifVersion}
        AND ("expires_at" IS NULL OR "expires_at" > ${s.now})`),
  ])
  if (!affected(result, 0)) {
    throw new StoreAppError("CONFLICT", `${input.type}/${input.key} changed; read it again`)
  }
  return { version: input.ifVersion + 1 }
}

export async function removeRecord(s: RecordScope, type: string, key: string): Promise<void> {
  await s.platform.atomic([
    s.platform.db
      .delete(storeAppRecords)
      .where(
        and(
          eq(storeAppRecords.appId, s.appId),
          eq(storeAppRecords.draftId, s.draftId),
          eq(storeAppRecords.type, type),
          eq(storeAppRecords.key, key),
        ),
      )
      .toSQL(),
  ])
}
