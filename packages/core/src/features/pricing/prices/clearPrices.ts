import { sql } from "drizzle-orm"
import { sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { reindexForVariantStatement } from "../../catalog/products/reindexForVariant"
import { variantIdByPublicId } from "../../catalog/products/statements"
import { auditActorOf } from "../../catalog/products/types"
import { refollowStatements, updateFollowers } from "../priceLists/followList"
import { findPriceList } from "../priceLists/statements"
import type { PricingCtx } from "../types"

/**
 * Takes the prices of these variants out of the list, quantity tiers included unless `minQty` names one. A list that follows
 * another one gives them the price of its rule again. Variants `mayWrite` refuses are left alone.
 */
export async function clearPrices(
  ctx: PricingCtx,
  input: {
    priceListPublicId: string
    variantPublicIds: readonly string[]
    minQty?: number
    mayWrite?: (variantPublicId: string) => Promise<boolean>
  },
): Promise<{ cleared: number }> {
  const { platform: p, now, channel } = ctx
  const { mayWrite } = input
  const asked = [...new Set(input.variantPublicIds)]
  const allowed = mayWrite ? await Promise.all(asked.map(mayWrite)) : null
  const variants = allowed ? asked.filter((_, index) => allowed[index]) : asked
  const list = await findPriceList(p.db, input.priceListPublicId, channel.id)
  if (variants.length === 0) return { cleared: 0 }
  await p.atomic([
    sqlStatement(sql`DELETE FROM "prices" WHERE "price_list_id" = ${list.id}
      AND ${input.minQty === undefined ? sql`TRUE` : sql`"min_qty" = ${input.minQty}`} AND "variant_id" IN
      (SELECT "id" FROM "product_variants"
        WHERE "public_id" IN (SELECT value FROM json_each(${JSON.stringify(variants)})))`),
    ...(await refollowStatements(p.db, list, variants, now)),
    // The catalog index shows the prices of the shop's own list.
    ...(list.id === channel.defaultPriceListId
      ? variants.map((id) =>
          reindexForVariantStatement(variantIdByPublicId(id), now, sql`1 = 1`, ctx.requestId),
        )
      : []),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "prices:write",
        entityType: "price_list",
        entityPublicId: list.publicId,
        channelId: channel.id,
        after: { publicId: list.publicId, cleared: variants.length },
        requestId: ctx.requestId,
      },
      now,
    ),
  ])
  await p.purge([`pl:${list.publicId}`])
  await updateFollowers(p, [list.id], variants, now)
  return { cleared: variants.length }
}
