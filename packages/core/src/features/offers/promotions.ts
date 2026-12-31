import { OFFER_CONFIGS, type OfferConfig, type OfferKind } from "@openmers/contract"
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
}

const REWARDS = {
  shipping: () => ({ code: "shippingPercent", args: { bp: 10_000 } }),
  percent: ({ bp }: { bp: number }) => ({ code: "linePercent", args: { bp } }),
  amount: ({ amount }: { amount: number }) => ({ code: "orderAmount", args: { amount } }),
}

const WANTED: { [K in OfferKind]?: (config: OfferConfig<K>, name: string) => WantedPromotion[] } = {
  cart: ({ basis, tiers }) =>
    tiers.map((tier) => ({
      name: tier.label,
      conditions: [
        basis === "amount"
          ? { code: "minAmount", args: { amount: tier.at } }
          : { code: "containsProducts", args: { minQuantity: tier.at } },
      ],
      actions: [REWARDS[tier.reward](tier)],
      // Two rewards off the order do not add up: the buyer gets the better one.
      combinesWith: tier.reward === "shipping" ? ["product", "order"] : ["product", "shipping"],
    })),
}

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
): Promise<string[]> {
  const wanted = on ? wantedPromotions(offer.kind as OfferKind, offer.config, offer.name) : []
  const { startsAt, endsAt } = offer
  const kept: string[] = []
  for (const [index, promotion] of wanted.entries()) {
    const patch = { conditions: [], ...promotion, startsAt, endsAt, enabled: true }
    const publicId = offer.promotions[index]
    const found = publicId ? await getPromotion(ctx, publicId) : null
    if (found) {
      const { version } = found
      await updatePromotion(ctx, { publicId: found.publicId, version, patch })
      kept.push(found.publicId)
    } else kept.push((await createPromotion(ctx, patch)).publicId)
  }
  for (const publicId of offer.promotions) if (!kept.includes(publicId)) await drop(ctx, publicId)
  return kept
}
