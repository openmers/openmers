import type { D1Binding, D1PreparedStatement, D1Result } from "./bindings"

type Cursor = { columnNames: string[]; raw(): Iterable<unknown[]> }

/** The SQLite database of a Durable Object; only the members used here. */
export type ObjectStorage = {
  sql: { exec(query: string, ...params: unknown[]): Cursor }
  transactionSync<T>(work: () => T): T
  deleteAll(): Promise<void>
}

type Statement = D1PreparedStatement & { execute(): D1Result }

/** A Durable Object's own database behind the D1 interface, so the D1 adapter works on it unchanged. */
export function objectD1(storage: ObjectStorage): D1Binding {
  const { sql } = storage
  const rowsOf = (query: string, params: unknown[]) => {
    const cursor = sql.exec(query, ...params)
    return { names: cursor.columnNames, rows: [...cursor.raw()] }
  }
  const prepare = (query: string, params: unknown[] = []): Statement => {
    const execute = () => {
      const { names, rows } = rowsOf(query, params)
      const results = rows.map((row) => Object.fromEntries(names.map((name, i) => [name, row[i]])))
      const reads = names.length > 0 && !/\breturning\b/i.test(query)
      const changes = reads ? 0 : Number(rowsOf("SELECT changes()", []).rows[0]?.[0])
      return { success: true, results, meta: { changes } }
    }
    return {
      execute,
      bind: (...values) => prepare(query, values),
      all: async <T>() => execute() as D1Result & { results: T[] },
      run: async () => execute(),
      async first<T>(column?: string) {
        const row = execute().results[0]
        return (row === undefined ? null : column ? row[column] : row) as T | null
      },
      async raw(options) {
        const { names, rows } = rowsOf(query, params)
        return options?.columnNames ? [names, ...rows] : rows
      },
    }
  }
  return {
    prepare: (query) => prepare(query),
    batch: async (statements) =>
      storage.transactionSync(() =>
        (statements as readonly Statement[]).map((statement) => statement.execute()),
      ),
  }
}
