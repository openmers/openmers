import { promotionChannels, promotions } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { promotionAmounts } from "../amounts"
import { convertWith, type Found, type ItemsInput } from "../collect"

export async function promotionItems({ db, channel, change, now }: ItemsInput): Promise<Found[]> {
  const rows = await db
    .select({
      id: promotions.id,
      publicId: promotions.publicId,
      name: promotions.name,
      conditions: promotions.conditions,
      actions: promotions.actions,
      links: sql<number>`(SELECT count(*) FROM "promotion_channels" l
        WHERE l."promotion_id" = "promotions"."id")`,
    })
    .from(promotionChannels)
    .innerJoin(promotions, eq(promotions.id, promotionChannels.promotionId))
    .where(eq(promotionChannels.channelId, channel.id))
  return rows.flatMap((row) => {
    const { value, before, after, any } = convertWith(change, (next) => ({
      conditions: promotionAmounts(row.conditions, next),
      actions: promotionAmounts(row.actions, next),
    }))
    if (!any) return []
    return {
      item: {
        kind: "promotion" as const,
        id: row.publicId,
        name: row.name,
        before,
        after,
        typed: false,
        shared: row.links > 1,
      },
      write: (guard) =>
        db
          .update(promotions)
          .set({ ...value, version: sql`${promotions.version} + 1`, updatedAt: now })
          .where(and(eq(promotions.id, row.id), guard))
          .toSQL(),
    } satisfies Found
  })
}
