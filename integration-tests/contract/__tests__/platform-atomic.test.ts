import type { AtomicStatement } from "@openmers/core"
import { settings } from "@openmers/db"
import {
  d1BindingOf,
  describeOnTargets,
  describeRaceOnTargets,
  expectExactlyOneWinner,
  openTestDb,
} from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { and, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/better-sqlite3"
import { describe, expect, it } from "vitest"
import { d1Atomic } from "../../../apps/api/src/platform/cloudflare/atomic"
import type { D1Binding } from "../../../apps/api/src/platform/cloudflare/bindings"
import { nodeAtomic } from "../../../apps/api/src/platform/node/atomic"
import { openNodeSqlite } from "../../../apps/api/src/platform/node/sqlite"

// Platform `atomic()` contract (01-platform-arayuzu §1). Targets: SQLite and D1.
// Statements are built with Drizzle `toSQL()`: the agreed AtomicStatement shape.

const qb = (conn: Database.Database) => drizzle(conn)

const insertSetting = (conn: Database.Database, key: string, value: unknown): AtomicStatement =>
  qb(conn)
    .insert(settings)
    .values({ scope: "global", key, value, createdAt: 0, updatedAt: 0 })
    .toSQL()

/** If the value is `from`, set it to `to`: a conditional write, "did I win" is read from the row count. */
const swapSetting = (conn: Database.Database, key: string, from: unknown, to: unknown) =>
  qb(conn)
    .update(settings)
    .set({ value: to })
    .where(and(eq(settings.key, key), eq(settings.value, from)))
    .toSQL()

const settingValue = (conn: Database.Database, key: string) =>
  qb(conn).select().from(settings).where(eq(settings.key, key)).get()?.value

/** The production adapter of the target the handle belongs to. */
const atomicOf = (conn: Database.Database) => {
  const binding = d1BindingOf(conn)
  return binding ? d1Atomic(binding as D1Binding) : nodeAtomic(conn)
}

describeOnTargets("platform atomic()", (getDb) => {
  it("when the second statement fails, the row written by the first does not remain", async () => {
    const conn = getDb()
    const atomic = atomicOf(conn)
    // an empty key violates settings_key_ck
    await expect(
      atomic([insertSetting(conn, "a", 1), insertSetting(conn, "", 2)]),
    ).rejects.toThrow()
    expect(settingValue(conn, "a")).toBeUndefined()
  })

  it("a statement whose condition does not hold returns 0; result length equals statement count", async () => {
    const conn = getDb()
    const atomic = atomicOf(conn)
    const result = await atomic([
      insertSetting(conn, "k", "a"),
      swapSetting(conn, "k", "a", "b"),
      swapSetting(conn, "k", "a", "c"),
    ])
    expect(result).toEqual([1, 1, 0])
    expect(settingValue(conn, "k")).toBe("b")
  })

  it("an empty statement array returns an empty result", async () => {
    expect(await atomicOf(getDb())([])).toEqual([])
  })
})

describeRaceOnTargets("platform atomic() race between two clients", (open) => {
  it("exactly one winner on the same conditional UPDATE", async () => {
    const file = await open()
    const [c1, c2] = [file.connect(), file.connect()]
    await atomicOf(c1)([insertSetting(c1, "token", "t0")])

    const claim = async (conn: Database.Database, to: string) => {
      const [n] = await atomicOf(conn)([swapSetting(conn, "token", "t0", to)])
      if (n !== 1) throw Object.assign(new Error("kaybetti"), { code: "CONFLICT" })
      return to
    }
    const winner = expectExactlyOneWinner(
      await Promise.allSettled([claim(c1, "w1"), claim(c2, "w2")]),
      "CONFLICT",
    )
    expect(settingValue(c2, "token")).toBe(winner)
    file.close()
  })
})

describe("[sqlite] openNodeSqlite", () => {
  it("WAL + pragmas; the read-only connection sees writes but cannot write", async () => {
    const file = openTestDb({ file: true })
    const sqlite = openNodeSqlite(file.path)
    try {
      expect(sqlite.write.pragma("journal_mode", { simple: true })).toBe("wal")
      expect(sqlite.write.pragma("synchronous", { simple: true })).toBe(1) // NORMAL
      expect(sqlite.write.pragma("foreign_keys", { simple: true })).toBe(1)
      expect(sqlite.read.pragma("busy_timeout", { simple: true })).toBe(5000)

      await nodeAtomic(sqlite.write)([insertSetting(sqlite.write, "r", "x")])
      expect(settingValue(sqlite.read, "r")).toBe("x")
      expect(() => sqlite.read.exec("DELETE FROM settings")).toThrow(/readonly/)
    } finally {
      sqlite.close()
      file.close()
    }
  })
})
