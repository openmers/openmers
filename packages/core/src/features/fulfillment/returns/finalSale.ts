import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { RETURN_RULES_KEY } from "../../settings/returnRules"

/** Whether the shop says it does not take this product back (its final-sale label). */
export async function isFinalSale(
  p: Pick<Platform, "batch">,
  input: { productPublicId: string; channelId: number },
): Promise<boolean> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT 1 FROM "products" p, json_each(p."tags") t
      WHERE p."public_id" = ${input.productPublicId} AND t."value" = (
        SELECT json_extract(s."value", '$.finalSaleTag') FROM "settings" s
        WHERE s."key" = ${RETURN_RULES_KEY} AND (s."scope" = 'global'
          OR (s."scope" = 'channel' AND s."scope_id" = ${input.channelId}))
        ORDER BY s."scope" = 'channel' DESC LIMIT 1)`),
  ])
  return rows.length > 0
}
