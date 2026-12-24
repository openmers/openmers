import { type FollowRule, priceLists } from "@openmers/db"
import { asc, desc, eq, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import { listGroupTargets, type PriceListGroup } from "../priceLists/groupTargets"
import type { PriceListType, PricingCtx } from "../types"

export type PriceListItem = {
  publicId: string
  name: string
  currency: string
  type: PriceListType
  priority: number
  startsAt: number | null
  endsAt: number | null
  includesTax: boolean
  status: "active" | "expired"
  createdAt: number
  updatedAt: number
  /** Groups a `contract` list is for. */
  customerGroups: PriceListGroup[]
  /** The shop's own prices; every other list can follow another one. */
  isDefault: boolean
  /** Set while the list takes its prices from another one. */
  follow: (FollowRule & { sourcePublicId: string }) | null
}

/** The channel's lists; walks the `(channel_id, type)` index. The number of lists per channel is small. */
export function listPriceListsQuery(db: Db, channelId: number) {
  return db
    .select({
      id: priceLists.id,
      publicId: priceLists.publicId,
      name: priceLists.name,
      currency: priceLists.currency,
      type: priceLists.type,
      priority: priceLists.priority,
      startsAt: priceLists.startsAt,
      endsAt: priceLists.endsAt,
      includesTax: priceLists.includesTax,
      status: priceLists.status,
      createdAt: priceLists.createdAt,
      updatedAt: priceLists.updatedAt,
      followRule: priceLists.followRule,
      sourcePublicId: sql<string | null>`(SELECT s."public_id" FROM "price_lists" s
        WHERE s."id" = "price_lists"."fx_source_price_list_id")`,
    })
    .from(priceLists)
    .where(eq(priceLists.channelId, channelId))
    .orderBy(asc(priceLists.type), desc(priceLists.priority), asc(priceLists.publicId))
}

export async function listPriceLists(ctx: Pick<PricingCtx, "platform" | "channel">) {
  const { db } = ctx.platform
  const [rows, groups] = await Promise.all([
    listPriceListsQuery(db, ctx.channel.id),
    listGroupTargets(db, ctx.channel.id),
  ])
  const lists = rows.map(
    ({ id, followRule, sourcePublicId, ...row }): PriceListItem => ({
      ...row,
      customerGroups: groups.get(row.publicId) ?? [],
      isDefault: id === ctx.channel.defaultPriceListId,
      follow: followRule && sourcePublicId ? { ...followRule, sourcePublicId } : null,
    }),
  )
  // clients take the first list of a type; for `base` that has to be the shop's own prices
  return lists.sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
}
