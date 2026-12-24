import { sql } from "drizzle-orm"
import { lineStock } from "../../../lib/setParts"
import { type Platform, sqlStatement } from "../../../platform"

/** Order line id to the shelves its goods are picked from; a line without a named shelf is left out. */
export async function lineBins(
  p: Pick<Platform, "batch">,
  orderPublicId: string,
): Promise<Map<string, string>> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "line", group_concat("bin", ', ') AS "bins" FROM (
        SELECT DISTINCT l."public_id" AS "line", s."bin" FROM "order_lines" l ${lineStock.join}
        JOIN "stock_levels" s ON s."variant_id" = ${lineStock.variantId}
          AND s."location_id" = ${lineStock.locationId}
        WHERE l."order_id" = (SELECT "id" FROM "orders" WHERE "public_id" = ${orderPublicId})
          AND s."bin" IS NOT NULL ORDER BY s."bin")
      GROUP BY "line"`),
  ])
  return new Map(rows.map((row) => [String(row.line), String(row.bins)]))
}
