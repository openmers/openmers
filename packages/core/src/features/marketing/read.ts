import { type MarketingLink, marketingCampaigns } from "@openmers/db"
import { and, desc, eq, sql } from "drizzle-orm"
import type { Db } from "../../platform"
import { type MarketingCtx, MarketingError } from "./types"

export type MarketingCampaign = {
  publicId: string
  name: string
  code: string
  also: string[]
  links: MarketingLink[]
  createdAt: number
}

const columns = {
  publicId: marketingCampaigns.publicId,
  name: marketingCampaigns.name,
  code: marketingCampaigns.code,
  also: marketingCampaigns.also,
  links: marketingCampaigns.links,
  createdAt: marketingCampaigns.createdAt,
}

/** Newest first; the 200 latest of the channel. */
export const channelCampaigns = (db: Db, channelId: number): Promise<MarketingCampaign[]> =>
  db
    .select(columns)
    .from(marketingCampaigns)
    .where(eq(marketingCampaigns.channelId, channelId))
    .orderBy(desc(marketingCampaigns.id))
    .limit(200)

export async function getMarketingCampaign(
  ctx: Pick<MarketingCtx, "platform" | "channel">,
  publicId: string,
): Promise<MarketingCampaign> {
  const [row] = await ctx.platform.db
    .select(columns)
    .from(marketingCampaigns)
    .where(
      and(
        eq(marketingCampaigns.publicId, publicId),
        eq(marketingCampaigns.channelId, ctx.channel.id),
      ),
    )
  if (!row) throw new MarketingError("NOT_FOUND", "campaign not found")
  return row
}

/** Address in the shop a short link leads to, marked with its campaign; `null` for an unknown one. */
export async function resolveMarketingLink(
  db: Db,
  channelId: number,
  code: string,
): Promise<string | null> {
  const [row] = await db
    .select({ campaign: marketingCampaigns.code, links: marketingCampaigns.links })
    .from(marketingCampaigns)
    .where(
      and(
        eq(marketingCampaigns.channelId, channelId),
        sql`EXISTS (SELECT 1 FROM json_each(${marketingCampaigns.links}) j
          WHERE json_extract(j."value", '$.code') = ${code})`,
      ),
    )
    .limit(1)
  const link = row?.links.find((item) => item.code === code)
  if (!row || !link) return null
  const url = new URL(link.path, "http://shop.invalid")
  url.searchParams.set("utm_source", link.source)
  url.searchParams.set("utm_campaign", row.campaign)
  return `${url.pathname}${url.search}${url.hash}`
}
