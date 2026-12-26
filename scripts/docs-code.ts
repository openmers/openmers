import { existsSync, readdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"
import { CORE, TABLES } from "./docs-code-texts"
import {
  cleanText,
  codeBlock,
  type Declared,
  exportsOf,
  type Kind,
  prose,
} from "./docs-declarations"

// The reference of the core's functions and of the database, written from the code; `docs-reference.ts` runs it.

export type Put = (path: string, text: string) => void
export type Page = (label: string, title: string, description: string, body: string) => string

const packages = join(import.meta.dirname, "../packages")
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
const split = (text: string | undefined) => (text ?? "").split("|").map((part) => part.trim())

export type Lang = { home: string; tr: boolean; say: (en: string, tr: string) => string }
export const LANGS: Lang[] = [
  { home: "docs", tr: false, say: (en) => en },
  { home: "docs/tr", tr: true, say: (_, tr) => tr },
]

const SECTIONS: [Kind, string, string][] = [
  ["function", "Functions", "İşlevler"],
  ["class", "Errors and classes", "Hatalar ve sınıflar"],
  ["const", "Values", "Değerler"],
  ["type", "Types", "Türler"],
]

const entry = ({ name, doc, code }: Declared) =>
  [`### ${name}`, prose(doc), codeBlock(code)].filter(Boolean).join("\n\n")

/** One page for each part of `@openmers/core`. */
export function corePages(put: Put, page: Page, problems: string[], dir: string) {
  const src = join(dir, "core/src")
  const open = exportsOf(join(src, "index.d.ts"))
  const parts = new Map<string, string>()
  for (const name of ["config", "ctx", "errors", "events", "http", "jobs", "lib", "platform"]) {
    const folder = join(src, name, "index.d.ts")
    parts.set(name, existsSync(folder) ? folder : join(src, `${name}.d.ts`))
  }
  for (const name of readdirSync(join(src, "features")).sort()) {
    const file = join(src, "features", name, "index.d.ts")
    if (existsSync(file)) parts.set(name, file)
  }
  const list: [string, number][] = []
  for (const [name, file] of parts) {
    const all = [...exportsOf(file).values()].filter((one) => open.has(one.name))
    if (all.length === 0) continue
    if (!CORE[name]) problems.push(`scripts/docs-code-texts.ts: CORE has no line for ${name}`)
    list.push([name, all.length])
    const [en = name, tr = name, about = "", hakkinda = ""] = split(CORE[name])
    for (const { home, say } of LANGS) {
      const sections = SECTIONS.flatMap(([kind, title, baslik]) => {
        const some = all.filter((one) => one.kind === kind)
        some.sort((a, b) => (a.name < b.name ? -1 : 1))
        return some.length ? [`## ${say(title, baslik)}\n\n${some.map(entry).join("\n\n")}`] : []
      })
      const first = all.find((one) => one.kind === "function") ?? all[0]
      const intro = codeBlock(
        `import { ${first?.kind === "type" ? "type " : ""}${first?.name} } from "@openmers/core"`,
      )
      put(
        `${home}/reference/(core-code)/core-${kebab(name)}.mdx`,
        page(
          say(en, tr),
          say(`Core: ${en}`, `Çekirdek: ${tr}`),
          say(about, hakkinda),
          `${intro}\n\n${sections.join("\n\n")}`,
        ),
      )
    }
  }
  for (const { home, tr, say } of LANGS) {
    const rows = list.map(([name, count]) => {
      const [en, trTitle, about, hakkinda] = split(CORE[name])
      return `| [${tr ? trTitle : en}](/reference/core-${kebab(name)}) | ${tr ? hakkinda : about} | ${count} |`
    })
    put(
      `${home}/reference/(core-code)/core-code.mdx`,
      page(
        say("Overview", "Genel bakış"),
        say("What does @openmers/core export?", "@openmers/core neleri dışa açar?"),
        say(
          "Every function, type and error of the core, by feature.",
          "Çekirdeğin bütün işlevleri, türleri ve hataları, konularına göre.",
        ),
        `${say(
          "The API, the scheduled jobs and the scripts of a shop all call these functions. Use them when you [extend the core](/develop/core-feature), write [a script](/develop/core-scripts) or [a module](/develop/modules). An app inside the shop uses the [app API](/develop/app-data) instead.\n\nThe pages are written from the code, so they always match it.",
          "API, zamanlanmış işler ve mağaza betikleri bu işlevleri çağırır. [Çekirdeği genişletirken](/develop/core-feature), [betik](/develop/core-scripts) veya [modül](/develop/modules) yazarken kullanırsınız. Mağaza içindeki uygulama bunların yerine [uygulama API'sini](/develop/app-data) kullanır.\n\nSayfalar koddan üretilir, bu yüzden her zaman kodla aynıdır. İşlevlerin açıklamaları kodun içinden geldiği için İngilizcedir.",
        )}\n\n| ${say("Part | What it holds | Exports", "Bölüm | İçeriği | Dışa açılan")} |\n| --- | --- | --- |\n${rows.join("\n")}`,
      ),
    )
  }
}

type Column = {
  name: string
  notNull: boolean
  primary: boolean
  hasDefault: boolean
  isUnique: boolean
  dataType: string
  enumValues?: string[]
  getSQLType: () => string
}
type Table = {
  name: string
  columns: Column[]
  indexes: { config: { name: string; unique: boolean; columns: { name?: string }[] } }[]
  primaryKeys: { columns: Column[] }[]
  foreignKeys: {
    reference: () => { columns: Column[]; foreignTable: object; foreignColumns: Column[] }
  }[]
}

const { getTableConfig } = createRequire(join(packages, "db/package.json"))(
  "drizzle-orm/sqlite-core",
) as { getTableConfig: (table: object) => Table }
const isTable = (value: unknown): value is object =>
  typeof value === "object" && value !== null && Symbol.for("drizzle:Name") in value

/** The comments that stand right above a column, by the column's name. */
function notesOf(source: string) {
  const notes = new Map<string, string>()
  let table = ""
  let note: string[] = []
  for (const line of source.split("\n")) {
    const comment = /^\s+\/\/ (.*)/.exec(line)
    table = /^ {2}"(\w+)",$/.exec(line)?.[1] ?? /sqliteTable\("(\w+)"/.exec(line)?.[1] ?? table
    const column = /^\s+\w+: \w+\("(\w+)"/.exec(line)?.[1]
    if (comment) note.push(comment[1] ?? "")
    else {
      if (column && note.length) notes.set(`${table}.${column}`, cleanText(note.join(" ")))
      note = []
    }
  }
  return notes
}

/** One page for each file of tables. */
export async function databasePages(put: Put, page: Page, problems: string[]) {
  const schema = join(packages, "db/src/schema")
  const list: [string, string[]][] = []
  for (const file of readdirSync(schema).sort()) {
    if (!file.endsWith(".ts") || file.endsWith(".test.ts") || file === "index.ts") continue
    const name = file.slice(0, -3)
    const tables = Object.values(await import(join(schema, file)))
      .filter(isTable)
      .map(getTableConfig)
    if (tables.length === 0) continue
    if (!TABLES[name]) problems.push(`scripts/docs-code-texts.ts: TABLES has no line for ${name}`)
    const notes = notesOf(readFileSync(join(schema, file), "utf8"))
    const names = tables.map((table) => table.name)
    list.push([name, names])
    const [en = name, tr = name] = split(TABLES[name])
    for (const { home, say } of LANGS) {
      const body = tables.map((table) => tableText(table, notes, say)).join("\n\n")
      const all = names.map((one) => `\`${one}\``).join(", ")
      put(
        `${home}/reference/(database)/db-${kebab(name)}.mdx`,
        page(say(en, tr), say(`Tables: ${en}`, `Tablolar: ${tr}`), all.replaceAll("`", ""), body),
      )
    }
  }
  const count = list.reduce((sum, [, names]) => sum + names.length, 0)
  for (const { home, tr, say } of LANGS) {
    const rows = list.map(([name, names]) => {
      const [en, trTitle] = split(TABLES[name])
      return `| [${tr ? trTitle : en}](/reference/db-${kebab(name)}) | ${names.map((one) => `\`${one}\``).join(", ")} |`
    })
    put(
      `${home}/reference/(database)/database.mdx`,
      page(
        say("Overview", "Genel bakış"),
        say("Which tables does the database have?", "Veritabanında hangi tablolar var?"),
        say(
          `All ${count} tables with their columns, rules and indexes.`,
          `${count} tablonun tamamı, sütunları, kuralları ve dizinleriyle.`,
        ),
        `${say(
          "The tables are the same on SQLite and on D1. Read them for reports and scripts, and write through the [core's functions](/reference/core-code): they keep prices, stock and the audit log right. How the schema is changed stands in [Database](/develop/core-database).\n\n- `id` is the number used inside the database. `public_id` is the one that leaves it.\n- Times are milliseconds since 1970, in UTC.\n- Money is a whole number in the smallest unit, so 19.90 is `1990`.\n- Tax rates are hundredths of a percent, so 20% is `2000`.",
          "Tablolar SQLite'ta ve D1'de aynıdır. Rapor ve betikler için okuyabilirsiniz, yazarken [çekirdeğin işlevlerini](/reference/core-code) kullanın. Fiyatı, stoğu ve denetim kaydını onlar doğru tutar. Şemanın nasıl değiştiği [Veritabanı](/develop/core-database) sayfasında.\n\n- `id` veritabanının içindeki numaradır. Dışarıya `public_id` verilir.\n- Zamanlar 1970'ten bu yana geçen milisaniyedir ve UTC'dir.\n- Para en küçük birimde tam sayıdır, yani 19,90 `1990` olarak durur.\n- Vergi oranları yüzdenin yüzde biridir, yani %20 `2000` olarak durur.\n\nSütun notları kodun içinden geldiği için İngilizcedir.",
        )}\n\n| ${say("Part | Tables", "Bölüm | Tablolar")} |\n| --- | --- |\n${rows.join("\n")}`,
      ),
    )
  }
}

function tableText(table: Table, notes: Map<string, string>, say: Lang["say"]) {
  const targets = new Map<string, string>()
  for (const key of table.foreignKeys) {
    const { columns, foreignTable, foreignColumns } = key.reference()
    const target = getTableConfig(foreignTable).name
    columns.forEach((column, i) => {
      targets.set(column.name, `→ \`${target}.${foreignColumns[i]?.name}\``)
    })
  }
  const inKey = new Set(table.primaryKeys.flatMap((key) => key.columns.map((one) => one.name)))
  const rows = table.columns.map((column) => {
    const rules = [
      column.primary || inKey.has(column.name) ? say("key", "anahtar") : "",
      column.notNull || column.primary ? "" : say("may be empty", "boş olabilir"),
      column.isUnique ? say("unique", "tek") : "",
      column.hasDefault && !column.primary ? say("has a default", "varsayılanı var") : "",
      targets.get(column.name) ?? "",
    ]
    const type = column.dataType === "json" ? "json" : column.getSQLType()
    const values = column.enumValues?.map((value) => `\`${value}\``).join(", ")
    const note = [prose(notes.get(`${table.name}.${column.name}`) ?? ""), values].filter(Boolean)
    return `| \`${column.name}\` | ${type} | ${rules.filter(Boolean).join(", ")} | ${note.join(" · ").replaceAll("|", "\\|")} |`
  })
  const indexes = table.indexes.map(({ config }) => {
    const columns = config.columns.map(
      (column) => `\`${column.name ?? say("expression", "ifade")}\``,
    )
    return `- \`${config.name}\`: ${columns.join(", ")}${config.unique ? say(" (unique)", " (tek)") : ""}`
  })
  const head = say("Column | Type | Rules | Note", "Sütun | Tür | Kurallar | Not")
  const text = `## ${table.name}\n\n| ${head} |\n| --- | --- | --- | --- |\n${rows.join("\n")}`
  return indexes.length
    ? `${text}\n\n**${say("Indexes", "Dizinler")}**\n\n${indexes.join("\n")}`
    : text
}
