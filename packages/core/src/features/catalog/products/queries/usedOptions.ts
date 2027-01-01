import { sql } from "drizzle-orm"
import { sqlStatement } from "../../../../platform"
import type { CatalogCtx } from "../types"

/** Most pairs of a name and a value that are read. */
const MAX = 500

/** Option names and their values in the shop's own language, the most used first. */
export async function usedOptions(
  ctx: Pick<CatalogCtx, "platform" | "channel">,
): Promise<{ name: string; values: string[] }[]> {
  const lang = ctx.channel.defaultLang
  // shortcut: counts the options of every product, keep a summary once shops have tens of thousands
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT ot."name" AS "name", vt."name" AS "value"
      FROM "product_options" o
      JOIN "products" p ON p."id" = o."product_id" AND p."deleted_at" IS NULL
      JOIN "product_option_translations" ot ON ot."option_id" = o."id" AND ot."lang" = ${lang}
      JOIN "option_values" v ON v."option_id" = o."id"
      JOIN "option_value_translations" vt ON vt."option_value_id" = v."id" AND vt."lang" = ${lang}
      GROUP BY 1, 2 ORDER BY COUNT(*) DESC, MIN(v."position"), 2 LIMIT ${MAX}`),
  ])
  const found = new Map<string, string[]>()
  for (const row of rows) {
    const name = String(row.name)
    found.set(name, [...(found.get(name) ?? []), String(row.value)])
  }
  return [...found].map(([name, values]) => ({ name, values }))
}
