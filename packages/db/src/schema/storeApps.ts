import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { createdAt, publicId, updatedAt } from "./columns"

// Small apps that live inside the shop (07-istemciler/09): files and data are rows, so the same app
// runs on both targets without a deploy. `app_installations` holds the apps that run elsewhere.

/** File name → SHA-256 of its text in `store_app_files`. */
type FileMap = Record<string, string>

/** Where a draft's files were read on GitHub; `ref` NULL is the default branch, `folder` empty the root. */
export type StoreAppSource = { repo: string; ref: string | null; folder: string; commit: string }

export type StoreAppSeen = { revision: number; at: number; text: string; errors: string[] }

export const storeApps = sqliteTable(
  "store_apps",
  {
    id: integer("id").primaryKey(),
    /** Short name used in addresses, e.g. `depot-notes`; never changes. */
    key: text("key").notNull(),
    name: text("name").notNull(),
    /** Live version number; NULL while the app only exists as a draft. */
    currentVersion: integer("current_version"),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    /** When the checkout rule gives no answer: let the order through, or stop it. */
    passOnFailure: integer("pass_on_failure", { mode: "boolean" }).notNull().default(false),
    /** Runs that failed one after another without a person watching; a good one starts over. */
    failures: integer("failures").notNull().default(0),
    lastError: text("last_error"),
    /** The owners were told about the failures since the last good run. */
    alertedAt: integer("alerted_at"),
    /** Last time it did something, to the hour. */
    lastUsedAt: integer("last_used_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("store_apps_key_uq").on(t.key)],
)

/** File texts by hash, shared by drafts and versions. */
export const storeAppFiles = sqliteTable("store_app_files", {
  hash: text("hash").primaryKey(),
  content: text("content").notNull(),
  createdAt: createdAt(),
})

/** What was applied, and by whom; rows are never changed. */
export const storeAppVersions = sqliteTable(
  "store_app_versions",
  {
    id: integer("id").primaryKey(),
    appId: integer("app_id")
      .notNull()
      .references(() => storeApps.id),
    number: integer("number").notNull(),
    files: text("files", { mode: "json" }).$type<FileMap>().notNull(),
    manifest: text("manifest", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    appliedByAdminId: integer("applied_by_admin_id"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("store_app_versions_number_uq").on(t.appId, t.number)],
)

export const storeAppDraftStatuses = ["open", "applied", "discarded"] as const

export const storeAppDrafts = sqliteTable(
  "store_app_drafts",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    appId: integer("app_id")
      .notNull()
      .references(() => storeApps.id),
    /** Live version the draft started from; NULL for a new app. */
    baseVersion: integer("base_version"),
    files: text("files", { mode: "json" }).$type<FileMap>().notNull(),
    /** Grows with every edit, so what is applied is what was reviewed. */
    revision: integer("revision").notNull().default(0),
    status: text("status", { enum: storeAppDraftStatuses }).notNull(),
    /** What the draft's page last showed in an admin's browser; the agent reads it. */
    seen: text("seen", { mode: "json" }).$type<StoreAppSeen>(),
    /** NULL for files written here or uploaded. */
    source: text("source", { mode: "json" }).$type<StoreAppSource>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("store_app_drafts_public_id_uq").on(t.publicId),
    index("store_app_drafts_app_idx").on(t.appId, t.status),
    check("store_app_drafts_status_ck", sql`${t.status} IN ('open', 'applied', 'discarded')`),
  ],
)

/** The apps' own data, one shape for all of them. */
export const storeAppRecords = sqliteTable(
  "store_app_records",
  {
    id: integer("id").primaryKey(),
    appId: integer("app_id")
      .notNull()
      .references(() => storeApps.id),
    /** Draft that wrote the record while being tried; 0 for live data (a NULL would not be unique). */
    draftId: integer("draft_id").notNull().default(0),
    type: text("type").notNull(),
    key: text("key").notNull(),
    data: text("data", { mode: "json" }).$type<unknown>().notNull(),
    version: integer("version").notNull().default(1),
    /** A claimed record is free again after this time. */
    expiresAt: integer("expires_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("store_app_records_key_uq").on(t.appId, t.draftId, t.type, t.key)],
)
