import { byPriority } from "../registry/compilePromotions"
import {
  CUSTOMER_PROMOTION_USES,
  type OneTimeCode,
  PROMOTION_CODES,
  PROMOTION_USED,
} from "../requires/collectRequirements"
import type { Adjustment, CompiledPromotion, Discount, PromoCart, PromoLine } from "../types"

export type PromotionResult = {
  promotionId: number
  /** Conditions held but there is no discount > 0 anywhere: does not consume the counter (08 §3 "no effect"). */
  effective: boolean
  discount: number
  /** The one-time code (`promotion_codes.id`) it was unlocked with; spent with the usage. */
  codeId?: number
  /** The code of the cart that unlocked it; absent for one that applies by itself. */
  code?: string
}

export type ApplyPromotionsResult = {
  adjustments: Adjustment[]
  /** Promotions whose conditions held, in application order. */
  results: PromotionResult[]
  /** Total discount per line (line + distributed order discount); tax is computed on top of this. */
  lineDiscounts: Record<string, number>
  shippingDiscount: number
}

function isLive(p: CompiledPromotion, cart: PromoCart, now: number, coupons: Set<string>): boolean {
  if (!p.channelIds.has(cart.channelId)) return false
  if (p.startsAt !== null && now < p.startsAt) return false
  if (p.endsAt !== null && now >= p.endsAt) return false
  // Amounts are stored without a currency and mean the channel default; never reuse them in another one.
  if (
    p.fixedAmount &&
    cart.currency &&
    cart.defaultCurrency &&
    cart.currency !== cart.defaultCurrency
  )
    return false
  const shared = p.couponCode !== null && coupons.has(p.couponCode.toUpperCase())
  if ((p.couponCode !== null || p.uniqueCodes) && !shared && !codeOf(p, cart)) return false
  // for display; correctness comes from the conditional increment at reservation
  const used = cart.data[PROMOTION_USED] as Record<number, number> | undefined
  if (p.usageLimit !== null && (used?.[p.id] ?? p.used) >= p.usageLimit) return false
  // Unknown buyer: no counts, the reserve guard decides.
  const uses = cart.data[CUSTOMER_PROMOTION_USES] as Record<number, number> | undefined
  if (p.perCustomerLimit !== null && uses && (uses[p.id] ?? 0) >= p.perCustomerLimit) return false
  return true
}

/** The unspent one-time code of this promotion in the cart. */
const codeOf = (p: CompiledPromotion, cart: PromoCart): OneTimeCode | undefined =>
  (cart.data[PROMOTION_CODES] as Record<number, OneTimeCode> | undefined)?.[p.id]

/** What a promotion sees: a `contract`-priced line is invisible without `applyToContract`. */
const linesFor = (promo: CompiledPromotion, cart: PromoCart) =>
  cart.lines.filter((l) => l.priceType !== "contract" || promo.applyToContract)

function holds(promo: CompiledPromotion, cart: PromoCart): boolean {
  const lines = linesFor(promo, cart)
  // Original line amounts, not what earlier promotions left: a stacked minAmount still sees the full cart.
  const subtotal = lines.reduce((n, l) => n + l.amount, 0)
  return promo.conditions.every((check) => check({ cart, lines, subtotal }))
}

// shortcut: more rivals than this are not all tried; raise it when shops run that many at once
const MAX_TRIED = 25

/**
 * Applies promotions to the cart (08-promosyon §2, pure). Date/channel/coupon filter, all conditions
 * true, then the order of `byPriority`. Of promotions with the same priority that do not go together, a
 * typed code included, the ones that save the buyer the most are kept.
 */
export function applyPromotions(input: {
  promotions: readonly CompiledPromotion[]
  cart: PromoCart
  now: number
}): ApplyPromotionsResult {
  const { cart, now } = input
  const coupons = new Set(cart.couponCodes.map((c) => c.trim().toUpperCase()))
  let kept = input.promotions
    .filter((p) => isLive(p, cart, now, coupons) && holds(p, cart))
    .sort(byPriority)
  const fits = (a: CompiledPromotion, b: CompiledPromotion) =>
    a === b || (byPriority(a, b) < 0 ? goTogether(a, b) : goTogether(b, a))
  let best = applyInOrder(kept, cart, coupons)
  for (const priority of new Set(kept.map((p) => p.priority))) {
    const all = kept
    const equal = all.filter((p) => p.priority === priority)
    const rivals = equal.filter((p) => !equal.every((other) => fits(p, other)))
    for (const one of rivals.slice(0, MAX_TRIED)) {
      const without = all.filter((p) => p.priority !== priority || fits(one, p))
      const result = applyInOrder(without, cart, coupons)
      if (!savesMore(result, best)) continue
      best = result
      kept = without
    }
  }
  return best
}

const linesSaved = (result: ApplyPromotionsResult) =>
  Object.values(result.lineDiscounts).reduce((n, amount) => n + amount, 0)

/** Products and order before shipping: its fee is not known until an address and a method are chosen. */
function savesMore(one: ApplyPromotionsResult, other: ApplyPromotionsResult): boolean {
  return (linesSaved(one) - linesSaved(other) || one.shippingDiscount - other.shippingDiscount) > 0
}

/**
 * Actions work on the amount **remaining** from earlier promotions (overlapping discounts never push a
 * line negative). A promotion that does not go together with an effective earlier one is skipped; an
 * ineffective (0 discount) one neither blocks others nor consumes the counter.
 */
function applyInOrder(
  promotions: readonly CompiledPromotion[],
  cart: PromoCart,
  coupons: ReadonlySet<string>,
): ApplyPromotionsResult {
  const remaining = new Map(cart.lines.map((l) => [l.key, l.amount]))
  let shipping = cart.shipping
  const out: ApplyPromotionsResult = {
    adjustments: [],
    results: [],
    lineDiscounts: Object.fromEntries(cart.lines.map((l) => [l.key, 0])),
    shippingDiscount: 0,
  }
  const applied: CompiledPromotion[] = []
  for (const promo of promotions) {
    if (!applied.every((earlier) => goTogether(earlier, promo))) continue
    const lines = linesFor(promo, cart)
    let discount = 0
    const eligible = new Set(lines.map((l) => l.key))
    const take = (line: PromoLine["key"], amount: number): number => {
      if (!eligible.has(line)) return 0
      const left = remaining.get(line) ?? 0
      const applied = Math.max(0, Math.min(left, amount))
      remaining.set(line, left - applied)
      out.lineDiscounts[line] = (out.lineDiscounts[line] ?? 0) + applied
      return applied
    }
    for (const action of promo.actions) {
      const state = {
        lines: lines.map((line) => ({ line, remaining: remaining.get(line.key) ?? 0 })),
        shipping,
      }
      for (const d of action(state)) {
        const given = applyDiscount(d, take, () => {
          const amount = Math.max(0, Math.min(shipping, d.amount))
          shipping -= amount
          out.shippingDiscount += amount
          return amount
        })
        if (given.amount > 0) out.adjustments.push({ ...given, promotionId: promo.id })
        discount += given.amount
      }
    }
    // the shared code is not spent, so it goes first
    const shared = promo.couponCode !== null && coupons.has(promo.couponCode.toUpperCase())
    const oneTime = shared ? undefined : codeOf(promo, cart)
    const code = shared ? promo.couponCode?.toUpperCase() : oneTime?.code
    out.results.push({
      promotionId: promo.id,
      effective: discount > 0,
      discount,
      ...(oneTime ? { codeId: oneTime.id } : {}),
      ...(code ? { code } : {}),
    })
    if (discount > 0) applied.push(promo)
  }
  return out
}

/** With `combinesWith` both have to name the other's kind; without it the earlier one's `stackable` decides. */
function goTogether(earlier: CompiledPromotion, later: CompiledPromotion): boolean {
  const names = (one: CompiledPromotion, other: CompiledPromotion, otherwise: boolean) =>
    one.combinesWith === null
      ? otherwise
      : other.classes.every((kind) => one.combinesWith?.includes(kind))
  return names(earlier, later, earlier.stackable) && names(later, earlier, true)
}

function applyDiscount(
  d: Discount,
  take: (key: string, amount: number) => number,
  takeShipping: () => number,
): Discount {
  if (d.target === "line") return { ...d, amount: take(d.lineKey, d.amount) }
  if (d.target === "shipping") return { ...d, amount: takeShipping() }
  const allocation = d.allocation.map((a) => ({ ...a, amount: take(a.lineKey, a.amount) }))
  return { ...d, allocation, amount: allocation.reduce((n, a) => n + a.amount, 0) }
}
