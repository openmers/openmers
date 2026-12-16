import {
  type CatalogPage,
  getPrices,
  type PriceCandidate,
  type PricingCtx,
  resolveCompanyPriceListId,
  resolvePrice,
  selectPriceLists,
} from "@openmers/core"
import { products, productVariants, variantChannels } from "@openmers/db"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { sessionPriceLists } from "../../commerce/config"
import type { ApiContext } from "../../rpc/base"

type Ctx = Pick<ApiContext, "ctx" | "customer" | "commerce" | "now">
type ReadCtx = Pick<PricingCtx, "platform" | "channel">
type Row = PriceCandidate & { variant: string }

/**
 * Session price lists (`public_id`) for a signed-in customer whose company has a price list:
 * company list first, then the customer's group lists and the channel's non-contract lists. `null`
 * for guests and customers without a company list, so their cached read-model prices stay unchanged.
 */
export async function companyPriceLists(ctx: Ctx): Promise<string[] | null> {
  const customer = ctx.customer
  if (!customer) return null
  const companyPriceListId = await resolveCompanyPriceListId(ctx.ctx.platform, {
    customerId: customer.id,
  })
  if (companyPriceListId === null) return null
  const config = await ctx.commerce.get(ctx.now)
  const own = selectPriceLists({
    companyPriceListId,
    groupPriceListIds: customer.priceListIds ?? [],
  })
  return sessionPriceLists(config, ctx.ctx.channel.id, own)
}

function groupByVariant(rows: readonly Row[]): Map<string, PriceCandidate[]> {
  const out = new Map<string, PriceCandidate[]>()
  for (const { variant, ...candidate } of rows) {
    const list = out.get(variant)
    if (list) list.push(candidate)
    else out.set(variant, [candidate])
  }
  return out
}

/** Unit price (quantity 1) from the same `resolvePrice` the cart uses; `null` when no list fits. */
function unitAmount(
  candidates: readonly PriceCandidate[],
  priceLists: readonly string[],
  currency: string,
  now: number,
): number | null {
  const resolved = resolvePrice({ candidates, priceLists, quantity: 1, currency, now })
  return resolved.ok ? resolved.price.amount : null
}

type VariantView = { id?: unknown; prices?: unknown }
type PriceView = { min: number | null; max: number | null; currency: string }

/** Overlay company/group prices on a product page view (`variants[].prices`, `price` min/max). */
export async function withProductPrices(
  ctx: ReadCtx,
  product: Record<string, unknown>,
  priceLists: readonly string[],
  now: number,
): Promise<Record<string, unknown>> {
  const variants = Array.isArray(product.variants) ? (product.variants as VariantView[]) : []
  const price = product.price as PriceView | undefined
  if (variants.length === 0 || !price) return product
  const ids = variants.flatMap((v) => (typeof v.id === "string" ? [v.id] : []))
  const rows = await getPrices(ctx, { variantPublicIds: ids, priceListPublicIds: priceLists })
  const byVariant = groupByVariant(rows)
  const amounts: number[] = []
  const nextVariants = variants.map((v) => {
    if (typeof v.id !== "string") return v
    const amount = unitAmount(byVariant.get(v.id) ?? [], priceLists, price.currency, now)
    if (amount === null) return { ...v, prices: [] }
    amounts.push(amount)
    return { ...v, prices: [{ minQty: 1, amount }] }
  })
  return {
    ...product,
    price: {
      ...price,
      min: amounts.length > 0 ? Math.min(...amounts) : null,
      max: amounts.length > 0 ? Math.max(...amounts) : null,
    },
    variants: nextVariants,
  }
}

/** Overlay company/group prices on list/search cards (`priceMin`, `priceMax`). */
export async function withCardPrices(
  ctx: ReadCtx,
  page: CatalogPage,
  priceLists: readonly string[],
  now: number,
): Promise<CatalogPage> {
  const productIds = [...new Set(page.items.map((item) => item.product))]
  if (productIds.length === 0) return page
  const variants = await ctx.platform.db
    .select({ product: products.publicId, variant: productVariants.publicId })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .innerJoin(variantChannels, eq(variantChannels.variantId, productVariants.id))
    .where(
      and(
        inArray(products.publicId, productIds),
        isNull(productVariants.deletedAt),
        eq(variantChannels.channelId, ctx.channel.id),
      ),
    )
  const variantsByProduct = new Map<string, string[]>()
  for (const row of variants) {
    const list = variantsByProduct.get(row.product)
    if (list) list.push(row.variant)
    else variantsByProduct.set(row.product, [row.variant])
  }
  const variantIds = [...new Set(variants.map((row) => row.variant))]
  const rows = await getPrices(ctx, {
    variantPublicIds: variantIds,
    priceListPublicIds: priceLists,
  })
  const candidates = groupByVariant(rows)
  return {
    ...page,
    items: page.items.map((card) => {
      const ids = variantsByProduct.get(card.product) ?? []
      const amounts = ids.flatMap((id) => {
        const amount = unitAmount(candidates.get(id) ?? [], priceLists, card.currency, now)
        return amount === null ? [] : [amount]
      })
      return {
        ...card,
        priceMin: amounts.length > 0 ? Math.min(...amounts) : null,
        priceMax: amounts.length > 0 ? Math.max(...amounts) : null,
      }
    }),
  }
}
