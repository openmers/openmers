import type { D1Binding, D1Session } from "./bindings"

/** D1 refuses a statement with more bound values; SQLite on the Node target takes thousands. */
const MAX_PARAMS = 100

const LIST = /\bin\s*\(\s*\?(?:\s*,\s*\?)+\s*\)/iy
const TEXT = /'(?:[^']|'')*'|"(?:[^"]|"")*"/y

/**
 * Turns every `in (?, ?, …)` list into one JSON value, read back with `json_each`. Returns the
 * statement unchanged when it has no such list or numbers its parameters.
 */
export function foldLists(sql: string, params: readonly unknown[]) {
  let out = ""
  let used = 0
  const folded: unknown[] = []
  for (let at = 0; at < sql.length; ) {
    const match = (pattern: RegExp) => {
      pattern.lastIndex = at
      return pattern.exec(sql)?.[0]
    }
    const char = sql[at] as string
    const text = char === "'" || char === '"' ? match(TEXT) : undefined
    const list = text || /\w/.test(sql[at - 1] ?? "") ? undefined : match(LIST)
    if (text) out += text
    else if (list) {
      const count = list.split("?").length - 1
      const values = params.slice(used, used + count)
      // JSON has no bytes; such a list stays as it is.
      if (values.some((value) => value !== null && typeof value === "object")) {
        out += list
        folded.push(...values)
      } else {
        out += `in (select "value" from json_each(?))`
        folded.push(JSON.stringify(values))
      }
      used += count
    } else {
      out += char
      if (char === "?") {
        if (/\d/.test(sql[at + 1] ?? "")) return { sql, params }
        folded.push(params[used++])
      }
    }
    at += (text ?? list ?? char).length
  }
  return used === params.length ? { sql: out, params: folded } : { sql, params }
}

function prepareWithLists(session: D1Session): D1Session["prepare"] {
  return (sql) => {
    const statement = session.prepare(sql)
    const bind = statement.bind.bind(statement)
    statement.bind = (...values) => {
      if (values.length <= MAX_PARAMS) return bind(...values)
      const folded = foldLists(sql, values)
      return session.prepare(folded.sql).bind(...folded.params)
    }
    return statement
  }
}

/** The same database for statements of any list length, so a query written for SQLite also runs here. */
export function withLongLists(db: D1Binding): D1Binding {
  const wrapped: D1Binding = {
    prepare: prepareWithLists(db),
    batch: (statements) => db.batch(statements),
  }
  if (db.exec) wrapped.exec = (query) => db.exec?.(query) as Promise<unknown>
  if (db.withSession) {
    wrapped.withSession = (from) => {
      const session = db.withSession?.(from) as D1Session
      return {
        prepare: prepareWithLists(session),
        batch: (statements) => session.batch(statements),
        getBookmark: () => session.getBookmark?.() ?? null,
      }
    }
  }
  return wrapped
}
