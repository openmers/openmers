import { sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import { CARD_COLUMNS, type CatalogIndexCtx, type CatalogPage, toCard } from "./shared"

export const RELATED_PRODUCTS_MAX = 12

/** Related product cards of one product in the current channel/language, in the stored order. */
export function relatedProductsQuery(input: {
  channelId: number
  lang: string
  productPublicId: string
}): AtomicStatement {
  const { channelId, lang, productPublicId } = input
  return sqlStatement(sql`SELECT ${CARD_COLUMNS}, NULL AS k
    FROM product_related pr
    JOIN products src ON src.id = pr.product_id
    JOIN products rel ON rel.id = pr.related_product_id
    JOIN catalog_index ci ON ci.channel_id = ${channelId} AND ci.lang = ${lang}
      AND ci.group_first = 1 AND ci.product_public_id = rel.public_id
    WHERE src.public_id = ${productPublicId} AND src.deleted_at IS NULL
      AND rel.deleted_at IS NULL AND rel.status = 'active'
      AND EXISTS (SELECT 1 FROM product_channels pc
        WHERE pc.product_id = rel.id AND pc.channel_id = ${channelId})
    ORDER BY pr.position, pr.related_product_id
    LIMIT ${RELATED_PRODUCTS_MAX}`)
}

/** Storefront related products ("You may also like"): active, channel-visible cards only. */
export async function listRelatedProducts(
  ctx: CatalogIndexCtx,
  productPublicId: string,
): Promise<CatalogPage> {
  const [rows = []] = await ctx.platform.batch([
    relatedProductsQuery({
      channelId: ctx.channel.id,
      lang: ctx.lang,
      productPublicId,
    }),
  ])
  return {
    items: rows.map((row) => toCard(ctx.platform.storage, row)),
    nextCursor: null,
  }
}
