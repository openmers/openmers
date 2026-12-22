import { type SQL, sql } from "drizzle-orm"

/**
 * ` - L / Black` for a variant (`v` in the caller's query by default), or an empty text without options. Appended to the
 * product name on cart and order lines, so mails, documents and the order screen say which one it
 * is. Falls back like the product name: the wanted language, then any, then the code.
 */
export function optionSuffixSql(lang: string | SQL, variantId: number | SQL = sql`v."id"`): SQL {
  return sql`coalesce((SELECT ' - ' || group_concat(o."label", ' / ') FROM (
    SELECT coalesce((SELECT t."name" FROM "option_value_translations" t
        WHERE t."option_value_id" = ov."id"
        ORDER BY lower(t."lang") = lower(${lang}) DESC, t."lang" LIMIT 1), ov."code") AS "label"
      FROM "variant_option_values" x
      JOIN "product_options" po ON po."id" = x."option_id"
      JOIN "option_values" ov ON ov."id" = x."option_value_id"
      WHERE x."variant_id" = ${variantId} ORDER BY po."position", po."id") o), '')`
}
