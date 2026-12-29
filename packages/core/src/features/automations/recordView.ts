import { customers, messageChannels } from "@openmers/db"
import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { reachable } from "../emailCampaigns"

/**
 * Remembers the product a signed-in customer opened last. Only where an automation that is on writes
 * about it, and only for customers who agreed to marketing; `item` is a product or a variant.
 */
export async function recordProductView(
  p: Pick<Platform, "db" | "atomic">,
  view: { customerId: number; channelId: number; item: string },
  now: number,
): Promise<void> {
  const { customerId, channelId, item } = view
  await p.atomic([
    sqlStatement(sql`INSERT INTO "customer_product_views"
      ("customer_id", "channel_id", "product_id", "viewed_at")
      SELECT ${customerId}, ${channelId}, x."id", ${now} FROM (
        SELECT "id" FROM "products" WHERE "public_id" = ${item}
        UNION SELECT "product_id" FROM "product_variants" WHERE "public_id" = ${item}) x
      WHERE EXISTS (SELECT 1 FROM "automations" a WHERE a."channel_id" = ${channelId}
          AND a."trigger" = 'product_viewed' AND a."enabled_at" IS NOT NULL)
        AND ${customerId} IN (SELECT ${customers.id} FROM ${customers} WHERE ${reachable(p, channelId, undefined, messageChannels)})
      LIMIT 1
      ON CONFLICT ("customer_id", "channel_id") DO UPDATE SET
        "product_id" = excluded."product_id", "viewed_at" = excluded."viewed_at"`),
  ])
}
