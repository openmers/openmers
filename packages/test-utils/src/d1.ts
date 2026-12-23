import { createHash, createHmac } from "node:crypto"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import Database from "better-sqlite3"
import { convertV4MiniflareOptions, Miniflare } from "miniflare"
import { migratedTemplate } from "./sqlite"

// Real D1 for tests: Miniflare runs the Workers runtime, and D1 stores each database in one SQLite
// file. The test body seeds and asserts through better-sqlite3 on that same file, while the platform
// under test talks to the D1 binding, so one synchronous test body covers both targets.

const MAX_DATABASES = 200
// Tests stub the global `fetch`; the database client must keep the real one.
const realFetch = globalThis.fetch
const OBJECT_KEY = "miniflare-D1DatabaseObject"
const D1_BINDING = Symbol.for("openmers.test.d1Binding")

// Runs statements on the real binding. Miniflare's own Node proxy blocks on every `prepare`/`bind`
// call; here one query or one batch is one request.
const WORKER = `export default {
  async fetch(request, env) {
    const { name, mode, stmts, options } = await request.json()
    const db = env[name]
    try {
      const list = stmts.map((s) => {
        const params = s.params.map((p) => (p && typeof p === "object" ? new Uint8Array(p.bytes) : p))
        return params.length ? db.prepare(s.sql).bind(...params) : db.prepare(s.sql)
      })
      const value = mode === "batch" ? await db.batch(list) : await list[0][mode](options ?? undefined)
      return Response.json({ value })
    } catch (error) {
      return Response.json({ error: String(error?.message ?? error), cause: String(error?.cause?.message ?? "") })
    }
  },
}`

type Bound = { sql: string; params: unknown[] }
type Send = (
  mode: "batch" | "all" | "run" | "raw",
  stmts: Bound[],
  options?: unknown,
) => Promise<unknown>

/** `D1Database` surface used by the adapter and Drizzle, over one request per call. */
function d1Client(send: Send) {
  const statement = (sql: string, params: unknown[]) => ({
    bound: { sql, params },
    bind: (...values: unknown[]) => statement(sql, values),
    all: () => send("all", [{ sql, params }]),
    run: () => send("run", [{ sql, params }]),
    raw: (options?: unknown) => send("raw", [{ sql, params }], options),
    async first(column?: string) {
      const { results } = (await send("all", [{ sql, params }])) as {
        results: Record<string, unknown>[]
      }
      const row = results[0]
      return row === undefined ? null : column ? row[column] : row
    },
  })
  return {
    prepare: (sql: string) => statement(sql, []),
    batch: (stmts: { bound: Bound }[]) =>
      send(
        "batch",
        stmts.map((s) => s.bound),
      ),
  }
}

/** D1 rejects `undefined`; JSON would turn it into null and hide the bug. */
function encodeParam(value: unknown): unknown {
  if (value === undefined) throw new Error("D1_TYPE_ERROR: Type 'undefined' not supported")
  return value instanceof Uint8Array ? { bytes: [...value] } : value
}

export type SharedTestDb = {
  /** Another client of the same database. */
  connect(): Database.Database
  close(): void
}

export type D1TestRuntime = {
  /** Fresh migrated D1 database; the returned handle opens its SQLite file. */
  open(): Promise<Database.Database>
  /** Fresh migrated D1 database for several concurrent clients. */
  openShared(): Promise<SharedTestDb>
  dispose(): Promise<void>
}

/** The D1 binding behind a handle opened by the D1 target; `undefined` for a plain SQLite handle. */
export function d1BindingOf(conn: Database.Database): unknown {
  return (conn as unknown as Record<symbol, unknown>)[D1_BINDING]
}

/** File name the runtime derives for a named Durable Object (D1 databases are Durable Objects). */
function objectId(name: string): string {
  const key = createHash("sha256").update(OBJECT_KEY).digest()
  const hmac = (data: string | Buffer) =>
    createHmac("sha256", key).update(data).digest().subarray(0, 16)
  const nameHmac = hmac(name)
  return Buffer.concat([nameHmac, hmac(nameHmac)]).toString("hex")
}

/** Writes a freshly migrated database where a Miniflare persisting to `dir` looks for D1 `name`. */
function writeMigratedD1(dir: string, name: string, database = migratedTemplate()): string {
  const files = join(dir, "d1", OBJECT_KEY)
  mkdirSync(files, { recursive: true })
  const file = join(files, `${objectId(name)}.sqlite`)
  writeFileSync(file, database)
  return file
}

export async function startD1(): Promise<D1TestRuntime> {
  const dir = mkdtempSync(join(tmpdir(), "openmers-d1-"))
  const names = Array.from({ length: MAX_DATABASES }, (_, i) => `db${i}`)
  const runtime = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: WORKER,
      compatibilityDate: "2026-12-01",
      d1Databases: Object.fromEntries(names.map((name) => [name, name])),
      resourcePersistencePath: dir,
    }),
  )
  const url = await runtime.ready
  const clientFor = (name: string) =>
    d1Client(async (mode, stmts, options) => {
      const response = await realFetch(url, {
        method: "POST",
        body: JSON.stringify({
          name,
          mode,
          options: options ?? null,
          stmts: stmts.map((s) => ({ sql: s.sql, params: s.params.map(encodeParam) })),
        }),
      })
      const reply = (await response.json()) as { value: unknown; error?: string; cause?: string }
      if (reply.error)
        throw new Error(reply.error, { cause: new Error(reply.cause || reply.error) })
      return reply.value
    })
  let used = 0
  const openShared = async (): Promise<SharedTestDb> => {
    const name = names[used++]
    if (!name) throw new Error(`a D1 test block may open at most ${MAX_DATABASES} databases`)
    const file = writeMigratedD1(dir, name)
    const binding = clientFor(name)
    // Guards the file name derivation: an unmigrated (empty) database here means it changed.
    await binding.prepare("SELECT 1 FROM settings LIMIT 1").all()
    const conns: Database.Database[] = []
    return {
      connect() {
        const conn = new Database(file)
        conn.pragma("foreign_keys = ON")
        Object.defineProperty(conn, D1_BINDING, { value: binding })
        conns.push(conn)
        return conn
      },
      close() {
        for (const conn of conns) conn.close()
      },
    }
  }
  return {
    openShared,
    open: async () => (await openShared()).connect(),
    async dispose() {
      await runtime.dispose()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

/** Runs a bundled Worker in the Workers runtime on a fresh migrated D1 (`DB`) and a KV (`KV`). */
export async function startWorkerScript(opts: {
  /** The bundle: its path or its text. */
  source: { scriptPath: string } | { script: string }
  bindings?: Record<string, string>
  /** Binding → class of a Durable Object with a database of its own. */
  objects?: Record<string, string>
  /** Contents of an existing SQLite database to start from instead of an empty migrated one. */
  database?: Buffer
  /** Answers every request the Worker sends out. */
  outbound?: (request: Request) => Promise<Response>
}) {
  const dir = mkdtempSync(join(tmpdir(), "openmers-worker-"))
  writeMigratedD1(dir, "shop", opts.database)
  const runtime = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      ...opts.source,
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      bindings: opts.bindings ?? {},
      durableObjects: Object.fromEntries(
        Object.entries(opts.objects ?? {}).map(([name, className]) => [
          name,
          { className, useSQLite: true },
        ]),
      ),
      workerLoaders: { LOADER: {} },
      d1Databases: { DB: "shop" },
      kvNamespaces: ["KV"],
      resourcePersistencePath: dir,
      ...(opts.outbound && { outboundService: opts.outbound as never }),
    }),
  )
  return {
    url: (await runtime.ready).origin,
    /** Fires the cron trigger and waits for the handler. */
    async cron() {
      await (await runtime.getWorker()).scheduled({ cron: "*/5 * * * *" })
    },
    async dispose() {
      await runtime.dispose()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

/** Runs a bundled Worker whose only binding is a Worker Loader (`LOADER`). */
export async function startLoaderWorker(script: string) {
  const runtime = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script,
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      workerLoaders: { LOADER: {} },
    }),
  )
  return { url: (await runtime.ready).origin, dispose: () => runtime.dispose() }
}
