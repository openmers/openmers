import {
  type CatalogPage,
  type FeedItem,
  getPrices,
  type PriceCandidate,
  type PricingCtx,
  reducedFrom,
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
 * Price lists the session may read, and whether prices can differ from the read model's (the customer's
 * own company or group list, or a sale). Guests get the channel's
 * non-contract lists so a market currency can still be priced without a login. `company` is the
 * chosen company public id (same resolution as the cart/checkout), needed when a customer belongs
 * to several companies.
 */
export async function catalogPriceLists(
  ctx: Ctx,
  company?: string,
): Promise<{ lists: string[]; overlay: boolean }> {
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
  const channelId = ctx.ctx.channel.id
  const own = selectPriceLists({
    companyPriceListId,
    groupPriceListIds: customer?.priceListIds ?? [],
  })
  return {
    lists: sessionPriceLists(lists, channelId, own),
    // the read model holds the default list only, so a running sale is laid over it as well
    overlay: own.length > 0 || lists.some((l) => l.channelId === channelId && l.type === "sale"),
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

type Shown = { amount: number; was: number | null }

/** Unit price (quantity 1) from `resolvePrice` and what it was reduced from; `null` when no list fits. */
function unitPrice(
  candidates: readonly PriceCandidate[],
  priceLists: readonly string[],
  currency: string,
  now: number,
): Shown | null {
  const input = { priceLists, quantity: 1, currency, now }
  const resolved = resolvePrice({ ...input, candidates })
  if (!resolved.ok) return null
  const { price } = resolved
  let was = reducedFrom(price)
  if (was === null && price.type === "sale") {
    // a sale list without its own "before" is a discount from the usual price
    const usual = resolvePrice({
      ...input,
      candidates: candidates.filter((c) => c.type === "base"),
    })
    if (usual.ok) was = reducedFrom({ amount: price.amount, compareAtAmount: usual.price.amount })
  }
  return { amount: price.amount, was }
}

/** Requested currency price, falling back to the channel currency price; never converts. */
function displayPrice(
  candidates: readonly PriceCandidate[],
  priceLists: readonly string[],
  requested: string | undefined,
  channelCurrency: string,
  now: number,
): (Shown & { currency: string }) | null {
  if (requested && requested !== channelCurrency) {
    const price = unitPrice(candidates, priceLists, requested, now)
    if (price) return { ...price, currency: requested }
  }
  const fallback = unitPrice(candidates, priceLists, channelCurrency, now)
  return fallback && { ...fallback, currency: channelCurrency }
}

/** Range of the prices in one currency; `was` belongs to the lowest. */
function rangeOf(priced: (Shown & { currency: string })[], currency: string) {
  const shown = priced.filter((p) => p.currency === currency)
  if (shown.length === 0) return { min: null, max: null, was: null }
  const amounts = shown.map((p) => p.amount)
  const min = Math.min(...amounts)
  const was = shown.find((p) => p.amount === min && p.was !== null)?.was ?? null
  return { min, max: Math.max(...amounts), was }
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
  const priced: (Shown & { currency: string })[] = []
  const nextVariants = variants.map((v) => {
    if (typeof v.id !== "string") return v
    const hit = displayPrice(byVariant.get(v.id) ?? [], priceLists, requested, channelCurrency, now)
    if (!hit) return { ...v, prices: [] }
    priced.push(hit)
    const { was, ...shown } = hit
    return { ...v, prices: [{ minQty: 1, ...shown, ...(was === null ? {} : { was }) }] }
  })
  const preferred =
    requested && priced.some((p) => p.currency === requested) ? requested : channelCurrency
  const range = rangeOf(priced, preferred)
  return {
    ...product,
    price: { ...price, ...range, currency: range.min === null ? price.currency : preferred },
    variants: nextVariants,
  }
}

/** Lays a running sale over the variants of the product feed. */
export async function withFeedPrices(
  ctx: ReadCtx,
  items: FeedItem[],
  priceLists: readonly string[],
  now: number,
): Promise<FeedItem[]> {
  const ids = items.map((item) => item.variant)
  const rows = await getPrices(ctx, { variantPublicIds: ids, priceListPublicIds: priceLists })
  const candidates = groupByVariant(rows)
  return items.map((item) => {
    const hit = unitPrice(candidates.get(item.variant) ?? [], priceLists, item.currency, now)
    return { ...item, price: hit?.amount ?? null, was: hit?.was ?? null }
  })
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
      const { min, max, was } = rangeOf(priced, preferred)
      return {
        ...card,
        currency: min === null ? card.currency : preferred,
        priceMin: min,
        priceMax: max,
        priceWas: was,
      }
    }),
  }
}
