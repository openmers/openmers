import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { resolveCompanyPriceListId } from "../../companies"
import { groupPriceListIds } from "../../customers"
import { orderSessionPriceLists, selectPriceLists } from "../../pricing"

/**
 * The lists the order's customer may buy from, chosen like the cart does: the order's company list
 * first, then the channel's non-contract lists, so another company's contract list never prices it.
 */
export async function orderPriceLists(
  platform: Pick<Platform, "batch">,
  input: {
    channelId: number
    customerId: number | null
    companyId: number | null
    customerGroupIds: readonly number[]
  },
): Promise<string[]> {
  const companyPriceListId =
    input.customerId === null
      ? null
      : await resolveCompanyPriceListId(platform, {
          customerId: input.customerId,
          companyId: input.companyId,
        })
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT "id", "public_id", "channel_id", "type" FROM "price_lists"
      WHERE "channel_id" = ${input.channelId}`),
  ])
  const lists = rows.map((row) => ({
    id: Number(row.id),
    publicId: String(row.public_id),
    channelId: Number(row.channel_id),
    type: String(row.type),
  }))
  const own = selectPriceLists({
    companyPriceListId,
    groupPriceListIds: await groupPriceListIds(platform, input.customerGroupIds),
  })
  return orderSessionPriceLists(lists, input.channelId, own)
}
