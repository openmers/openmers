import { type Copies, CopyError, LEFT_OUT_OF_COPIES } from "@openmers/core"
import { d1Atomic, d1Batch } from "./atomic"
import type { D1Binding } from "./bindings"
import { createD1 } from "./d1"
import { withLongLists } from "./longLists"
import { type ObjectStorage, objectD1 } from "./sqlStorage"

/** The rows pass through the object's memory (128 MB) once. */
const MAX_ROWS = 100_000
const PAGE = 5_000

/** Objects with a copy in use; every request of an object has the same `storage`. */
const inUse = new WeakSet<ObjectStorage>()

type Part = { type: string; name: string; sql: string }
type Rows = { table: string; names: string[]; rows: unknown[][] }

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`
const isVirtual = ({ sql }: Part) => /^create virtual table/i.test(sql)

async function schemaOf(live: D1Binding): Promise<Part[]> {
  const { results }: { results: Part[] } = await live
    .prepare(
      `SELECT "type", "name", "sql" FROM sqlite_master WHERE "sql" IS NOT NULL
       AND "name" NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND "name" NOT LIKE '\\_cf\\_%' ESCAPE '\\'`,
    )
    .all<Part>()
  const virtual = results.filter(isVirtual)
  // SQLite makes the tables behind a search table itself
  const behind = ({ name }: Part) => virtual.some((part) => name.startsWith(`${part.name}_`))
  return results.filter((part) => !behind(part) && part.name !== "d1_migrations")
}

async function countRows(live: D1Binding, tables: readonly string[]): Promise<number> {
  const counted = await live.batch(
    tables.map((table) => live.prepare(`SELECT count(*) AS "n" FROM ${quoted(table)}`)),
  )
  const counts = counted.flatMap(({ results }) => (results ?? []) as { n: number }[])
  return counts.reduce((sum, { n }) => sum + n, 0)
}

async function readTable(live: D1Binding, part: Part): Promise<Rows> {
  const table = quoted(part.name)
  const hasRowid = !/without rowid/i.test(part.sql)
  const all: Rows = { table: part.name, names: [], rows: [] }
  for (let last: unknown = -(2 ** 53); ; ) {
    const query = hasRowid
      ? `SELECT rowid AS "rowid", * FROM ${table} WHERE rowid > ? ORDER BY rowid LIMIT ${PAGE}`
      : `SELECT * FROM ${table} LIMIT ${PAGE} OFFSET ?`
    const [names, ...rows] = await live
      .prepare(query)
      .bind(hasRowid ? last : all.rows.length)
      .raw({ columnNames: true })
    all.names = names as string[]
    // one by one: a page is too long for a spread argument list
    for (const row of rows) all.rows.push(row)
    if (rows.length < PAGE) return all
    last = rows.at(-1)?.[0]
  }
}

/** The names a row is inserted with; an integer key is its rowid already. */
function insertOf(part: Part, { names }: Rows) {
  const skip = !isVirtual(part) && names[0] === "rowid" ? 1 : 0
  const columns = names.slice(skip)
  const marks = columns.map(() => "?").join(", ")
  const list = columns.map(quoted).join(", ")
  return { skip, sql: `INSERT INTO ${quoted(part.name)} (${list}) VALUES (${marks})` }
}

/**
 * Copies D1 into the own database of the Durable Object that serves this request, which D1 itself cannot
 * do. The object is one chat or one draft, so other requests keep their speed.
 */
export function objectCopies(live: D1Binding, storage: ObjectStorage): Copies {
  async function fill(): Promise<void> {
    await storage.deleteAll()
    const parts = await schemaOf(live)
    const tables = parts.filter(({ type }) => type === "table")
    const leftOut: readonly string[] = LEFT_OUT_OF_COPIES
    const wanted = tables.filter(({ name }) => !leftOut.includes(name))
    const total = await countRows(
      live,
      wanted.map(({ name }) => name),
    )
    if (total > MAX_ROWS) {
      throw new CopyError(`the shop has ${total} rows; a trial copy holds at most ${MAX_ROWS}`)
    }
    const read = new Map<string, Rows>()
    for (const part of wanted) read.set(part.name, await readTable(live, part))
    storage.transactionSync(() => {
      storage.sql.exec("PRAGMA defer_foreign_keys = ON")
      for (const { sql } of tables) storage.sql.exec(sql)
      for (const part of wanted) {
        const rows = read.get(part.name)
        if (!rows || rows.rows.length === 0) continue
        const { skip, sql } = insertOf(part, rows)
        for (const row of rows.rows) storage.sql.exec(sql, ...row.slice(skip))
      }
      // the object may keep one transaction open over several calls, and the trial's own writes must be checked
      storage.sql.exec("PRAGMA defer_foreign_keys = OFF")
      // last: a trigger must not run for the rows above
      for (const { type, sql } of parts) if (type !== "table") storage.sql.exec(sql)
    })
  }

  return {
    async open() {
      if (inUse.has(storage)) throw new CopyError("another trial is running; try again in a moment")
      inUse.add(storage)
      const close = async () => {
        await storage.deleteAll().finally(() => inUse.delete(storage))
      }
      try {
        await fill()
      } catch (error) {
        await close()
        throw error
      }
      const copy = withLongLists(objectD1(storage))
      const { db } = createD1(copy)
      return { db, readDb: db, atomic: d1Atomic(copy), batch: d1Batch(copy), close }
    },
  }
}
