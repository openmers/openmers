import {
  type CatalogPage,
  getPrices,
  type PriceCandidate,
  type PricingCtx,
  resolveCompanyPriceListId,
  resolveOrderCompany,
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
 * Price lists the session may read and whether any of them is the customer's own (company or group). Guests get the channel's
 * non-contract lists so a market currency can still be priced without a login. `company` is the
 * chosen company public id (same resolution as the cart/checkout), needed when a customer belongs
 * to several companies.
 */
export async function catalogPriceLists(
  ctx: Ctx,
  company?: string,
): Promise<{ lists: string[]; ownLists: boolean }> {
  const customer = ctx.customer
  // Without a chosen company the single-company fallback applies (a multi-company customer would
  // make `resolveOrderCompany` demand one, which a plain catalog read must not).
  const companyId =
    customer && company !== undefined
      ? await resolveOrderCompany(ctx.ctx.platform, customer.id, company)
      : null
  const companyPriceListId = customer
    ? await resolveCompanyPriceListId(ctx.ctx.platform, { customerId: customer.id, companyId })
    : null
  const lists = await ctx.commerce.priceLists(ctx.now)
  const own = selectPriceLists({
    companyPriceListId,
    groupPriceListIds: customer?.priceListIds ?? [],
  })
  return {
    lists: sessionPriceLists(lists, ctx.ctx.channel.id, own),
    ownLists: own.length > 0,
  }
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

/** Unit price (quantity 1) from `resolvePrice`; `null` when no list fits. */
function unitPrice(
  candidates: readonly PriceCandidate[],
  priceLists: readonly string[],
  currency: string,
  now: number,
): number | null {
  const resolved = resolvePrice({ candidates, priceLists, quantity: 1, currency, now })
  return resolved.ok ? resolved.price.amount : null
}

/** Requested currency price, falling back to the channel currency price; never converts. */
function displayPrice(
  candidates: readonly PriceCandidate[],
  priceLists: readonly string[],
  requested: string | undefined,
  channelCurrency: string,
  now: number,
): { amount: number; currency: string } | null {
  if (requested && requested !== channelCurrency) {
    const amount = unitPrice(candidates, priceLists, requested, now)
    if (amount !== null) return { amount, currency: requested }
  }
  const fallback = unitPrice(candidates, priceLists, channelCurrency, now)
  return fallback === null ? null : { amount: fallback, currency: channelCurrency }
}

type VariantView = { id?: unknown; prices?: unknown }
type PriceView = { min: number | null; max: number | null; currency: string }

/** Overlay session/company prices and optional market prices on a product page view. */
export async function withProductPrices(
  ctx: ReadCtx,
  product: Record<string, unknown>,
  priceLists: readonly string[],
  now: number,
  requested?: string,
): Promise<Record<string, unknown>> {
  const variants = Array.isArray(product.variants) ? (product.variants as VariantView[]) : []
  const price = product.price as PriceView | undefined
  if (variants.length === 0 || !price) return product
  const ids = variants.flatMap((v) => (typeof v.id === "string" ? [v.id] : []))
  const rows = await getPrices(ctx, { variantPublicIds: ids, priceListPublicIds: priceLists })
  const byVariant = groupByVariant(rows)
  const channelCurrency = price.currency
  const priced: { amount: number; currency: string }[] = []
  const nextVariants = variants.map((v) => {
    if (typeof v.id !== "string") return v
    const hit = displayPrice(byVariant.get(v.id) ?? [], priceLists, requested, channelCurrency, now)
    if (!hit) return { ...v, prices: [] }
    priced.push(hit)
    return { ...v, prices: [{ minQty: 1, amount: hit.amount, currency: hit.currency }] }
  })
  const preferred =
    requested && priced.some((p) => p.currency === requested) ? requested : channelCurrency
  const amounts = priced.filter((p) => p.currency === preferred).map((p) => p.amount)
  return {
    ...product,
    price: {
      ...price,
      currency: amounts.length > 0 ? preferred : price.currency,
      min: amounts.length > 0 ? Math.min(...amounts) : null,
      max: amounts.length > 0 ? Math.max(...amounts) : null,
    },
    variants: nextVariants,
  }
}

/** Overlay session/company prices and optional market prices on list/search cards. */
export async function withCardPrices(
  ctx: ReadCtx,
  page: CatalogPage,
  priceLists: readonly string[],
  now: number,
  requested?: string,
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
      const priced = ids.flatMap((id) => {
        const hit = displayPrice(
          candidates.get(id) ?? [],
          priceLists,
          requested,
          card.currency,
          now,
        )
        return hit ? [hit] : []
      })
      const preferred =
        requested && priced.some((p) => p.currency === requested) ? requested : card.currency
      const amounts = priced.filter((p) => p.currency === preferred).map((p) => p.amount)
      return {
        ...card,
        currency: amounts.length > 0 ? preferred : card.currency,
        priceMin: amounts.length > 0 ? Math.min(...amounts) : null,
        priceMax: amounts.length > 0 ? Math.max(...amounts) : null,
      }
    }),
  }
}
