import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { firstAssetKeys } from "../../catalog"
import type { OrderView } from "../../orders"
import { lineBins } from "../generate/lineBins"
import { documentLang } from "../labels"
import { isoDate } from "../render/helpers"
import { loadPickListFields } from "../templates/store"
import type { TemplateCtx } from "../templates/types"
import { collectPicks } from "./collectPicks"
import { pickListHtml } from "./pickListHtml"

/** Order line id to the first picture of its product. */
async function lineImages(
  p: Pick<Platform, "batch" | "db" | "storage">,
  channelId: number,
  orderPublicIds: string[],
): Promise<Map<string, string>> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT l."public_id" AS "line", v."product_id" AS "product" FROM "order_lines" l
      JOIN "orders" o ON o."id" = l."order_id" JOIN "product_variants" v ON v."id" = l."variant_id"
      WHERE o."public_id" IN (SELECT "value" FROM json_each(${JSON.stringify(orderPublicIds)}))`),
  ])
  const products = [...new Set(rows.map((row) => Number(row.product)))]
  const keys = await firstAssetKeys(p.db, channelId, products)
  return new Map(
    rows.flatMap((row) => {
      const key = keys.get(Number(row.product))
      return key ? [[String(row.line), p.storage.url(key)] as const] : []
    }),
  )
}

/** One list for the warehouse over several orders, in the order of the shelves. */
export async function generatePickList(
  ctx: TemplateCtx,
  input: { orders: OrderView[]; channelName: string },
): Promise<{ html: string }> {
  const { platform: p, channel } = ctx
  const ids = input.orders.map((order) => order.publicId)
  const fields = await loadPickListFields(ctx)
  const [bins, images] = await Promise.all([
    Promise.all(ids.map((id) => lineBins(p, id))),
    fields.includes("image") ? lineImages(p, channel.id, ids) : new Map<string, string>(),
  ])
  return {
    html: pickListHtml({
      picks: collectPicks(
        input.orders,
        new Map(bins.flatMap((map) => [...map])),
        images,
        documentLang(ctx.lang),
      ),
      fields,
      channelName: input.channelName,
      lang: documentLang(ctx.lang),
      date: isoDate(ctx.now, channel.timezone ?? ""),
    }),
  }
}
