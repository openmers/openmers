import {
  afterGives,
  type BundleTier,
  OFFER_CONFIGS,
  type OfferConfig,
  type OfferKind,
  popupRewards,
} from "@openmers/contract"
import {
  createPromotion,
  deletePromotion,
  getPromotion,
  PromotionAdminError,
  type PromotionPatch,
  type PromotionRuleInput,
  updatePromotion,
} from "../promotions"
import type { OfferRow } from "./read"
import type { OfferCtx } from "./types"

/** A discount a sales tool promises; the shop's own promotion engine gives it. */
export type WantedPromotion = {
  /** Buyers read it beside the discount in their cart. */
  name: string
  conditions?: PromotionRuleInput[]
  actions: PromotionRuleInput[]
  combinesWith: NonNullable<PromotionPatch["combinesWith"]>
  /** Works only with codes, and goes on when the sales tool is paused or over: people hold them. */
  uniqueCodes?: true
}

const REWARDS = {
  shipping: () => ({ code: "shippingPercent", args: { bp: 10_000 } }),
  percent: ({ bp }: { bp: number }) => ({ code: "linePercent", args: { bp } }),
  amount: ({ amount }: { amount: number }) => ({ code: "orderAmount", args: { amount } }),
}

function tierDiscount(tier: BundleTier): Record<string, number> | null {
  if (tier.discount === "none") return null
  if (tier.discount === "percent") return { bp: tier.bp }
  if (tier.discount === "free") return { free: tier.free }
  return { [tier.discount]: tier[tier.discount] }
}

/** A set is one of each, so a free piece says nothing there. */
const setDiscount = (tier: BundleTier) => (tier.discount === "free" ? null : tierDiscount(tier))

const WANTED: { [K in OfferKind]?: (config: OfferConfig<K>, name: string) => WantedPromotion[] } = {
  cart: ({ basis, tiers }) =>
    tiers.flatMap((tier) => {
      // a gift is a line of the cart, see `gifts.ts`
      if (tier.reward === "gift") return []
      return {
        name: tier.label,
        conditions: [
          basis === "amount"
            ? { code: "minAmount", args: { amount: tier.at } }
            : { code: "containsProducts", args: { minQuantity: tier.at } },
        ],
        actions: [REWARDS[tier.reward](tier)],
        // Two rewards off the order do not add up: the buyer gets the better one.
        combinesWith: tier.reward === "shipping" ? ["product", "order"] : ["product", "shipping"],
      }
    }),
  bundle: (config, name) => {
    const called = config.discountName || config.heading || name
    const { products, collections, hiddenProducts, tiers, items } = config
    if (config.mode === "set") {
      const [tier] = tiers
      const off = tier && setDiscount(tier)
      if (!off || items.length === 0) return []
      const set = {
        setProductIds: items.map(({ product }) => product),
        setQuantities: items.map(({ quantity }) => quantity),
      }
      const actions = [{ code: "productSet", args: { ...set, ...off } }]
      return [{ name: called, actions, combinesWith: ["product", "order", "shipping"] }]
    }
    // a mix without its products is not for the whole shop
    if (config.mode === "mix" && products.length + collections.length === 0) return []
    const filter = {
      ...(products.length > 0 ? { productIds: products } : {}),
      ...(collections.length > 0 ? { collectionIds: collections } : {}),
    }
    const steps = tiers.flatMap((tier) => {
      const off = tierDiscount(tier)
      return off ? [{ quantity: tier.quantity, ...off }] : []
    })
    const wanted: WantedPromotion[] = []
    if (steps.length > 0) {
      const except = hiddenProducts.length > 0 ? { exceptProductIds: hiddenProducts } : {}
      const per = config.mode === "mix" ? "all" : "product"
      const args = { ...filter, ...except, per, tiers: steps }
      const actions = [{ code: "tieredPrice", args }]
      wanted.push({ name: called, actions, combinesWith: ["order", "shipping"] })
    }
    const freeFrom = tiers.filter(({ shipping }) => shipping).map(({ quantity }) => quantity)
    if (freeFrom.length > 0) {
      const args = { ...filter, minQuantity: Math.min(...freeFrom) }
      wanted.push({
        name: called,
        conditions: [{ code: "containsProducts", args }],
        actions: [{ code: "shippingPercent", args: { bp: 10_000 } }],
        combinesWith: ["product", "order"],
      })
    }
    return wanted
  },
  popup: (config, name) =>
    popupRewards(config).map(({ reward, bp, amount }) => ({
      name,
      conditions:
        config.minAmount > 0 ? [{ code: "minAmount", args: { amount: config.minAmount } }] : [],
      actions: [REWARDS[reward === "none" ? "percent" : reward]({ bp, amount })],
      combinesWith: reward === "shipping" ? ["product", "order"] : ["product", "shipping"],
      uniqueCodes: true,
    })),
  after: ({ steps }, name) =>
    steps
      .filter(afterGives)
      .map(({ product, quantity, discount, bp, amount, shipping, heading }) => {
        const off = discount === "percent" ? { bp } : { amount }
        const price = {
          productIds: [product],
          tiers: [{ quantity: 1, ...off }],
          maxUnits: quantity,
        }
        return {
          name: heading || name,
          conditions: [{ code: "containsProducts", args: { productIds: [product] } }],
          actions: [
            ...(discount === "none" ? [] : [{ code: "tieredPrice", args: price }]),
            ...(shipping ? [REWARDS.shipping()] : []),
          ],
          combinesWith: ["product", "order", "shipping"],
          uniqueCodes: true,
        }
      }),
  upsell: ({ products, collections, items, discountName, heading }, name) => {
    const bought = {
      buyQuantity: 1,
      ...(products.length > 0 ? { buyProductIds: products } : {}),
      ...(collections.length > 0 ? { buyCollectionIds: collections } : {}),
    }
    const actions = items.flatMap(({ product, discount, bp, amount }) =>
      discount === "none"
        ? []
        : [
            {
              code: "buyXGetY",
              args: {
                ...bought,
                getProductIds: [product],
                getQuantity: 1,
                ...(discount === "percent" ? { bp } : { amount }),
              },
            },
          ],
    )
    if (actions.length === 0) return []
    const called = discountName || heading || name
    return [{ name: called, actions, combinesWith: ["product", "order", "shipping"] }]
  },
}

const byCode = (kind: string) => kind === "popup" || kind === "after"

export function wantedPromotions(
  kind: OfferKind,
  config: Record<string, unknown>,
  name: string,
): WantedPromotion[] {
  const wanted = WANTED[kind] as ((config: unknown, name: string) => WantedPromotion[]) | undefined
  return wanted?.(OFFER_CONFIGS[kind].parse(config), name) ?? []
}

/** Off, and gone when no order used it. */
async function drop(ctx: OfferCtx, publicId: string): Promise<void> {
  const found = await getPromotion(ctx, publicId)
  if (!found) return
  if (found.enabled) {
    await updatePromotion(ctx, { publicId, version: found.version, patch: { enabled: false } })
  }
  try {
    await deletePromotion(ctx, { publicId })
  } catch (error) {
    if (!(error instanceof PromotionAdminError)) throw error
  }
}

/**
 * Makes the promotions of a sales tool what its settings ask for, and returns their public ids. Only a
 * published one has any; `on` false takes them away.
 */
export async function syncPromotions(
  ctx: OfferCtx,
  offer: Pick<OfferRow, "kind" | "name" | "config" | "startsAt" | "endsAt" | "promotions">,
  on: boolean,
  deleted = false,
): Promise<string[]> {
  if (!on && !deleted && byCode(offer.kind)) return offer.promotions
  const wanted = on ? wantedPromotions(offer.kind as OfferKind, offer.config, offer.name) : []
  const { startsAt, endsAt } = byCode(offer.kind) ? { startsAt: null, endsAt: null } : offer
  const kept: string[] = []
  for (const [index, { uniqueCodes, ...promotion }] of wanted.entries()) {
    const patch = { conditions: [], ...promotion, startsAt, endsAt, enabled: true }
    const publicId = offer.promotions[index]
    const found = publicId ? await getPromotion(ctx, publicId) : null
    if (found) {
      const { version } = found
      await updatePromotion(ctx, { publicId: found.publicId, version, patch })
      kept.push(found.publicId)
    } else kept.push((await createPromotion(ctx, { ...patch, uniqueCodes })).publicId)
  }
  for (const publicId of offer.promotions) if (!kept.includes(publicId)) await drop(ctx, publicId)
  return kept
}
