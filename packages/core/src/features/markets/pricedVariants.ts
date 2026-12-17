import { priceLists, prices, productVariants } from "@openmers/db"
import { and, eq, gt, isNull, lte, ne, or, sql } from "drizzle-orm"
import type { MarketsCtx } from "./types"

// shortcut: mirrors apps/api `sessionPriceLists` (guest set: channel's live non-contract lists) + `resolvePrice` currency/live filters in one grouped query. Move to core pricing if storefront selection changes.
export async function pricedVariantCounts(
  ctx: Pick<MarketsCtx, "platform" | "channel" | "now">,
): Promise<Map<string, number>> {
  const rows = await ctx.platform.db
    .select({ currency: prices.currency, count: sql<number>`count(distinct ${prices.variantId})` })
    .from(prices)
    .innerJoin(priceLists, eq(priceLists.id, prices.priceListId))
    .innerJoin(productVariants, eq(productVariants.id, prices.variantId))
    .where(
      and(
        eq(priceLists.channelId, ctx.channel.id),
        ne(priceLists.type, "contract"),
        eq(priceLists.status, "active"),
        or(isNull(priceLists.startsAt), lte(priceLists.startsAt, ctx.now)),
        or(isNull(priceLists.endsAt), gt(priceLists.endsAt, ctx.now)),
        isNull(productVariants.deletedAt),
      ),
    )
    .groupBy(prices.currency)
  return new Map(rows.map((row) => [row.currency, Number(row.count)]))
}
