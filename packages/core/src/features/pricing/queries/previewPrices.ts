import { products, productVariants } from "@openmers/db"
import { and, eq, inArray, isNull, type SQL } from "drizzle-orm"
import { variantLabels } from "../../../lib/variantLabels"
import { findPriceList } from "../priceLists/statements"
import type { PricingCtx } from "../types"
import { getPrices } from "./getPrices"

/** Prices shown before they are written; more are only counted. */
const SHOWN = 20

type PriceEntry = {
  variantPublicId: string
  minQty?: number
  amount: number
  compareAtAmount?: number | null
}

/** What `setPrices` would change, in words a merchant knows: product, price now and price after. */
export async function previewPrices(
  ctx: Pick<PricingCtx, "platform" | "channel" | "lang">,
  input: {
    priceListPublicId: string
    items: readonly PriceEntry[]
    /** Admin `products` record policy; variants outside it keep their id as their name. */
    scoped?: SQL
  },
) {
  const { db } = ctx.platform
  const channelId = ctx.channel.id
  const list = await findPriceList(db, input.priceListPublicId, channelId)
  const items = input.items.slice(0, SHOWN)
  const variantPublicIds = [...new Set(items.map((item) => item.variantPublicId))]
  const [variants, now] = await Promise.all([
    db
      .select({
        id: productVariants.id,
        productId: productVariants.productId,
        publicId: productVariants.publicId,
      })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(
        and(
          inArray(productVariants.publicId, variantPublicIds),
          isNull(productVariants.deletedAt),
          input.scoped,
        ),
      ),
    getPrices(ctx, {
      variantPublicIds,
      priceListPublicIds: [input.priceListPublicId],
      scoped: input.scoped,
    }),
  ])
  const labels = await variantLabels(db, { rows: variants, lang: ctx.lang, channelId })
  return {
    list: list.name,
    currency: list.currency,
    prices: items.map(({ variantPublicId, minQty = 1, amount, compareAtAmount }) => {
      const id = variants.find((variant) => variant.publicId === variantPublicId)?.id
      const label = id === undefined ? undefined : labels.get(id)
      const name = [label?.product, label?.variant].filter(Boolean).join(", ")
      const before = now.find((row) => row.variant === variantPublicId && row.minQty === minQty)
      return {
        name: name || variantPublicId,
        minQty,
        before: before?.amount ?? null,
        amount,
        compareAtAmount: compareAtAmount ?? null,
      }
    }),
  }
}
