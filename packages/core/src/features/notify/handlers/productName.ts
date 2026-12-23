import { type SQL, sql } from "drizzle-orm"
import { optionSuffixSql } from "../../../lib/optionSuffixSql"

/** Name of the variant aliased `v` in a mail: the shopper's language and the channel's own text first. */
export const productNameSql = (lang: SQL, channelId: SQL) =>
  sql`coalesce((SELECT t."name" FROM "product_translations" t
    WHERE t."product_id" = v."product_id"
      AND (t."channel_id" IS NULL OR t."channel_id" = ${channelId})
    ORDER BY lower(t."lang") = lower(${lang}) DESC,
      t."channel_id" IS NOT NULL DESC, t."id" LIMIT 1)
      || ${optionSuffixSql(lang)}, v."sku")`
