import { offers } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import type { OfferCtx } from "./types"

/** The sales tool a promotion belongs to, which sets it; `null` for one a person made. */
export async function offerOfPromotion(ctx: OfferCtx, promotion: string) {
  const { publicId, kind, name } = offers
  const [found] = await ctx.platform.db
    .select({ publicId, kind, name })
    .from(offers)
    .where(
      and(
        eq(offers.channelId, ctx.channel.id),
        sql`EXISTS (SELECT 1 FROM json_each(${offers.promotions}) p WHERE p."value" = ${promotion})`,
      ),
    )
    .limit(1)
  return found ?? null
}
