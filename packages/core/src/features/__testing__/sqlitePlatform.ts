// Tests only: builds the parts of `Platform` these features use on real SQLite, or on the real D1
// adapter when the handle comes from the runner's D1 target.
// The app adapter is `apps/api/src/platform/node/`; the goal here is that tests do not mock the driver.
// Ports (storage/cache/…) are not fakes but minimal in-memory equivalents; job consumer tests
// require the real `Platform` type.
import * as schema from "@openmers/db"
import { d1BindingOf } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { drizzle } from "drizzle-orm/better-sqlite3"
import { d1Atomic, d1Batch } from "../../../../../apps/api/src/platform/cloudflare/atomic"
import type { D1Binding } from "../../../../../apps/api/src/platform/cloudflare/bindings"
import { createD1 } from "../../../../../apps/api/src/platform/cloudflare/d1"
import type { AtomicStatement, BatchRows, Entitlements, Platform } from "../../platform"
import { selfHostEntitlements } from "../entitlements"
import { memoryStorage } from "../media/storage/drivers/memory"

export function sqlitePlatform(
  conn: Database.Database,
  opts: { entitlements?: Entitlements } = {},
): Platform & {
  batchCalls(): number
  storage: ReturnType<typeof memoryStorage>
} {
  let batchCalls = 0
  const binding = d1BindingOf(conn) as D1Binding | undefined
  const d1 = binding && { ...createD1(binding), atomic: d1Atomic(binding), batch: d1Batch(binding) }
  const db = d1?.db ?? drizzle(conn, { schema })
  const entries = new Map<string, unknown>()
  return {
    db,
    readDb: d1?.readDb ?? db,
    async atomic(stmts: readonly AtomicStatement[]): Promise<number[]> {
      if (d1) return d1.atomic(stmts)
      return conn.transaction(() =>
        stmts.map((s) => conn.prepare(s.sql).run(...s.params).changes),
      )()
    },
    async batch(queries: readonly AtomicStatement[]): Promise<BatchRows[]> {
      batchCalls += 1
      if (d1) return d1.batch(queries)
      return queries.map((q) => conn.prepare(q.sql).all(...q.params) as BatchRows)
    },
    storage: memoryStorage(),
    cache: {
      get: async <T>(key: string) => entries.get(key) as T | undefined,
      set: async <T>(key: string, value: T) => {
        entries.set(key, value)
      },
      delete: async (key: string) => {
        entries.delete(key)
      },
    },
    purge: async () => undefined,
    enqueue: async () => undefined,
    rateLimit: async () => ({ ok: true }),
    entitlements: opts.entitlements ?? selfHostEntitlements,
    secrets: {},
    /** How many times `p.batch` was called (single round trip assertion). */
    batchCalls: () => batchCalls,
  }
}
