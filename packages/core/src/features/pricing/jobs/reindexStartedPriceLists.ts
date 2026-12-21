import { type SQL, sql } from "drizzle-orm"
import type { JobContext } from "../../../jobs/types"
import { sqlStatement } from "../../../platform"
import { reindexForVariantStatement } from "../../catalog/products/reindexForVariant"
import { expirePriceLists } from "./expirePriceLists"

/**
 * Queues a `reindex` for every priced variant of a channel default list whose `starts_at` passed in
 * `(since, now]`: the index leaves a not-yet-live default list unpriced, so it must be rebuilt once the
 * window opens. The caller passes the previous run's clock as `since`, so consecutive runs see disjoint
 * windows and each start is queued once; the outbox `dedupe_key` merges variants of one product.
 * Returns the number of lists handled.
 */
export async function reindexStartedPriceLists(
  ctx: Pick<JobContext, "platform" | "now">,
  since: number,
): Promise<number> {
  const { platform: p, now } = ctx
  if (since >= now) return 0
  const live = (id: SQL) => sql`EXISTS (
    SELECT 1 FROM "price_lists" WHERE "id" = ${id} AND "status" = 'active'
      AND "starts_at" <= ${now} AND ("ends_at" IS NULL OR "ends_at" > ${now}))`
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "id" FROM "price_lists"
      WHERE "status" = 'active' AND "starts_at" > ${since} AND "starts_at" <= ${now}
        AND ("ends_at" IS NULL OR "ends_at" > ${now})
        AND "id" IN (SELECT "default_price_list_id" FROM "channels")
      ORDER BY "id"`),
  ])
  for (const row of rows) {
    const id = Number(row.id)
    const [priceRows = []] = await p.batch([
      sqlStatement(sql`SELECT DISTINCT "variant_id" FROM "prices" WHERE "price_list_id" = ${id}`),
    ])
    if (priceRows.length === 0) continue
    await p.atomic(
      priceRows.map((price) =>
        reindexForVariantStatement(sql`${Number(price.variant_id)}`, now, live(sql`${id}`)),
      ),
    )
  }
  return rows.length
}

/** Look-back for the first run, when no previous run clock exists. */
const FIRST_RUN_WINDOW_MS = 86_400_000

/**
 * The periodic price-list step: expires lists past `ends_at`, then queues reindexes for default lists
 * whose `starts_at` passed since `since` (the previous finished run; a one-day look-back when `null`).
 * Returns expired plus started lists.
 */
export async function maintainPriceLists(
  ctx: Pick<JobContext, "platform" | "now">,
  since: number | null,
): Promise<number> {
  const { expired } = await expirePriceLists(ctx)
  return expired + (await reindexStartedPriceLists(ctx, since ?? ctx.now - FIRST_RUN_WINDOW_MS))
}
