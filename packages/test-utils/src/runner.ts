import type Database from "better-sqlite3"
import { afterAll, afterEach, beforeAll, beforeEach, describe } from "vitest"
import { type D1TestRuntime, type SharedTestDb, startD1 } from "./d1"
import { openTestDb } from "./sqlite"

export type TargetName = "sqlite" | "d1"

const TARGETS: readonly TargetName[] = ["sqlite", "d1"]
// Every D1 statement is a request to the Workers runtime; long loops pass 5 s on a loaded machine.
const TIMEOUT = { sqlite: {}, d1: { timeout: 20_000 } } as const

/** One Workers runtime per describe block. */
function useD1(ready: (runtime: D1TestRuntime) => void): void {
  let runtime: D1TestRuntime | undefined
  beforeAll(async () => {
    runtime = await startD1()
    ready(runtime)
  }, 60_000)
  afterAll(() => runtime?.dispose())
}

/**
 * Race tests: `open` gives a fresh database that several clients connect to, on every target. The
 * file is SQLite with independent connections, or one D1 database called concurrently.
 */
export function describeRaceOnTargets(
  name: string,
  fn: (open: () => Promise<SharedTestDb>) => void,
): void {
  for (const target of TARGETS) {
    describe(`[${target}] ${name}`, TIMEOUT[target], () => {
      let d1: D1TestRuntime | undefined
      if (target === "d1") {
        useD1((runtime) => {
          d1 = runtime
        })
      }
      fn(async () => (d1 ? d1.openShared() : openTestDb({ file: true })))
    })
  }
}

/**
 * Runs the same test body on every target with a fresh database; the connection closes after each
 * test. A target that cannot start fails its tests, it is never skipped.
 */
export function describeOnTargets(
  name: string,
  fn: (getDb: () => Database.Database, target: TargetName) => void,
): void {
  for (const target of TARGETS) {
    describe(`[${target}] ${name}`, TIMEOUT[target], () => {
      let db: Database.Database | undefined
      let d1: D1TestRuntime | undefined
      if (target === "d1") {
        useD1((runtime) => {
          d1 = runtime
        })
      }
      beforeEach(async () => {
        db = d1 ? await d1.open() : openTestDb()
      })
      afterEach(() => {
        db?.close()
        db = undefined
      })
      fn(() => {
        if (!db) throw new Error("getDb yalnız test içinde çağrılır")
        return db
      }, target)
    })
  }
}
