import { d1BindingOf, describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { D1Binding } from "./bindings"
import { foldLists, withLongLists } from "./longLists"

it("folds the lists and keeps the other values in place", () => {
  expect(
    foldLists(
      `select '?, in (?, ?)' from "t" where "a" = ? and "b" in (?, ?, ?) and "c" not in (?, ?)`,
      [1, "x", 2, null, 3, 4],
    ),
  ).toEqual({
    sql: `select '?, in (?, ?)' from "t" where "a" = ? and "b" in (select "value" from json_each(?)) and "c" not in (select "value" from json_each(?))`,
    params: [1, '["x",2,null]', "[3,4]"],
  })
  const bytes = [new Uint8Array([1]), new Uint8Array([2])]
  expect(foldLists("select 1 where x in (?, ?)", bytes).params).toEqual(bytes)
  const numbered = { sql: "select ?1 where x in (?, ?)", params: [1, 2, 3] }
  expect(foldLists(numbered.sql, numbered.params)).toEqual(numbered)
})

describeOnTargets("withLongLists", (getDb) => {
  it("lets a long list through where D1 itself refuses it", async () => {
    const raw = d1BindingOf(getDb()) as D1Binding | undefined
    // Plain SQLite has no such limit, so there is nothing to wrap on that target.
    if (!raw) return
    const names = ["10", ...Array.from({ length: 150 }, (_, i) => `n${i}`)]
    const list = names.map(() => "?").join(", ")
    const seed = raw
      .prepare(
        "INSERT INTO facets (code, private, created_at, updated_at) VALUES (?, 0, 7, 7), ('n149', 0, 8, 8)",
      )
      .bind("10")
    await raw.batch([seed])
    const sql = `SELECT "code" FROM "facets" WHERE "created_at" < ? AND "code" IN (${list}) ORDER BY "code"`
    await expect(
      raw
        .prepare(sql)
        .bind(9, ...names)
        .all(),
    ).rejects.toThrow(/too many/i)

    const db = withLongLists(raw)
    const { results } = await db
      .prepare(sql)
      .bind(9, ...names)
      .all()
    expect(results).toEqual([{ code: "10" }, { code: "n149" }])
    // Numbers given as such meet an integer column, also inside a batch.
    const times = Array.from({ length: 120 }, (_, i) => i)
    const byTime = `SELECT "code" FROM "facets" WHERE "created_at" IN (${times.map(() => "?").join(", ")})`
    const [batched] = await db.batch([db.prepare(byTime).bind(...times)])
    expect(batched?.results).toHaveLength(2)
  })
})
