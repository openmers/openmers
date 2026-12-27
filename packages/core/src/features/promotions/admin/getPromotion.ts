import { channels, promotionChannels, promotions } from "@openmers/db"
import { eq } from "drizzle-orm"
import { publicRefs } from "./recordRefs"
import type { PromotionAdminCtx, PromotionDetail, PromotionRule } from "./types"

/** Normalized read for admin: the promotion row plus its channel `public_id`s. */
export async function getPromotion(
  ctx: Pick<PromotionAdminCtx, "platform">,
  publicId: string,
): Promise<PromotionDetail | null> {
  const db = ctx.platform.db
  const row = (
    await db.select().from(promotions).where(eq(promotions.publicId, publicId)).limit(1)
  )[0]
  if (!row) return null
  const channelRows = await db
    .select({ publicId: channels.publicId })
    .from(promotionChannels)
    .innerJoin(channels, eq(channels.id, promotionChannels.channelId))
    .where(eq(promotionChannels.promotionId, row.id))
    .orderBy(channels.id)
  return {
    publicId: row.publicId,
    name: row.name,
    version: row.version,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    enabled: row.enabled,
    priority: row.priority,
    couponCode: row.couponCode,
    uniqueCodes: row.uniqueCodes,
    usageLimit: row.usageLimit,
    perCustomerLimit: row.perCustomerLimit,
    used: row.used,
    conditions: await publicRefs(ctx.platform, row.conditions as PromotionRule[]),
    actions: await publicRefs(ctx.platform, row.actions as PromotionRule[]),
    stackable: row.stackable,
    combinesWith: row.combinesWith,
    applyToContract: row.applyToContract,
    tags: row.tags ?? [],
    channelIds: channelRows.map((channel) => channel.publicId),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}
