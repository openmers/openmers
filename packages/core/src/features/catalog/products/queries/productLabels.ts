import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../../platform"

const MAX = 500

/** Vendors, product types, tags and Google categories already in use, so a form can offer them. */
export async function productLabels(
  p: Pick<Platform, "batch">,
): Promise<{ vendors: string[]; types: string[]; tags: string[]; categories: string[] }> {
  const used = (column: "vendor" | "product_type" | "google_category") =>
    sqlStatement(sql`SELECT DISTINCT ${sql.identifier(column)} AS "label" FROM "products"
      WHERE "deleted_at" IS NULL AND ${sql.identifier(column)} IS NOT NULL ORDER BY 1 LIMIT ${MAX}`)
  const [vendors = [], types = [], tags = [], categories = []] = await p.batch([
    used("vendor"),
    used("product_type"),
    sqlStatement(sql`SELECT DISTINCT t."value" AS "label" FROM "products" p, json_each(p."tags") t
      WHERE p."deleted_at" IS NULL AND p."tags" IS NOT NULL ORDER BY 1 LIMIT ${MAX}`),
    used("google_category"),
  ])
  const labels = (rows: typeof tags) => rows.map((row) => String(row.label))
  return {
    vendors: labels(vendors),
    types: labels(types),
    tags: labels(tags),
    categories: labels(categories),
  }
}
