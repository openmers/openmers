import { sql } from "drizzle-orm"
import { type Db, type Platform, sqlStatement } from "../../../platform"
import { CATALOG_LISTINGS } from "../../cache"

export const BESTSELLER_WINDOW_DAYS = 30

/**
 * 02-katalog: rewrites `sales_rank` (1 = best seller per channel, by line quantity of non-cancelled
 * orders placed within the last `BESTSELLER_WINDOW_DAYS` days, ties to the lower product id) on the
 * card rows in one statement. Only changed rows are written; unsold products keep NULL.
 */
export async function refreshSalesRanks(
  platform: Platform,
  now: number = Date.now(),
): Promise<void> {
  const since = now - BESTSELLER_WINDOW_DAYS * 24 * 60 * 60 * 1000
  await platform.atomic([
    sqlStatement(sql`WITH ranked AS MATERIALIZED (
      SELECT o.channel_id AS channel_id, pv.product_id AS product_id,
        ROW_NUMBER() OVER (PARTITION BY o.channel_id
          ORDER BY SUM(ol.quantity) DESC, pv.product_id) AS rank
      FROM orders o
      JOIN order_lines ol ON ol.order_id = o.id
      JOIN product_variants pv ON pv.id = ol.variant_id
      WHERE o.state <> 'cancelled' AND o.placed_at >= ${since}
      GROUP BY o.channel_id, pv.product_id
    )
    UPDATE catalog_index SET sales_rank = (SELECT r.rank FROM ranked r
      WHERE r.channel_id = catalog_index.channel_id AND r.product_id = catalog_index.product_id)
    WHERE group_first = 1 AND sales_rank IS NOT (SELECT r.rank FROM ranked r
      WHERE r.channel_id = catalog_index.channel_id AND r.product_id = catalog_index.product_id)`),
  ])
  await platform.purge([CATALOG_LISTINGS])
}

/** The ranks already in the index, so a product reindex does not wipe them until the next refresh. */
export async function loadIndexedSalesRanks(
  db: Db,
  productId: number,
): Promise<Record<number, number>> {
  const rows = await db.all<{ channel_id: number; rank: number }>(sql`
    SELECT channel_id, MIN(sales_rank) AS rank FROM catalog_index
    WHERE product_id = ${productId} AND sales_rank IS NOT NULL GROUP BY channel_id`)
  return Object.fromEntries(rows.map((row) => [Number(row.channel_id), Number(row.rank)]))
}
