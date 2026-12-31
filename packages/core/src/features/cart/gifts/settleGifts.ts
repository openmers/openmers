import { stockNeeds } from "../../../lib/setParts"
import { chooseSources } from "../../../lib/stockSources"
import { priceLines } from "../calculate/steps/priceLines"
import type { CalcConfig, PricedLine } from "../calculate/types"
import type { CartData, CartLineData } from "../queries/cartData"

/** One piece the shop adds for nothing once the cart earns it. */
export type GiftRule = {
  /** The cart line it becomes, see `giftKey`. */
  lineKey: string
  variantId: number
  /** What the cart has to be worth, in the shop's own currency, or how many items it holds. */
  basis: "amount" | "quantity"
  at: number
  /** product: all of it from one product; all: everything that counts together. */
  per: "product" | "all"
  /** What counts; everything when both are absent. */
  productIds?: number[]
  collectionIds?: number[]
  exceptProductIds?: number[]
  startsAt: number | null
  endsAt: number | null
}

export type GiftChanges = { add: GiftRule[]; remove: number[] }

function counts(rule: GiftRule, line: PricedLine): boolean {
  const { productIds, collectionIds, exceptProductIds } = rule
  if (exceptProductIds?.includes(line.productId)) return false
  if (!productIds && !collectionIds) return true
  return Boolean(
    productIds?.includes(line.productId) ||
      line.collectionIds?.some((id) => collectionIds?.includes(id)),
  )
}

export function earns(rule: GiftRule, lines: readonly PricedLine[], now: number): boolean {
  if ((rule.startsAt ?? now) > now || (rule.endsAt ?? now + 1) <= now) return false
  const sums = new Map<number, number>()
  for (const line of lines) {
    if (line.gift || !counts(rule, line)) continue
    const group = rule.per === "all" ? 0 : line.productId
    const size = rule.basis === "amount" ? line.amount : line.quantity
    sums.set(group, (sums.get(group) ?? 0) + size)
  }
  return Math.max(0, ...sums.values()) >= rule.at
}

/** Whether the shop has the piece on top of everything else in the cart. */
function inStock(data: CartData, lines: readonly CartLineData[], gift: CartLineData): boolean {
  const all = stockNeeds([...lines])
  return [...stockNeeds([gift]).keys()].every((id) =>
    Boolean(chooseSources(data.stock, id, all.get(id) ?? 0)),
  )
}

/**
 * The cart with only the gifts it earns right now, and what has to be written for the stored one to be
 * the same. A line with a price of its own is a gift in any cart but a draft order.
 */
export function settleGifts(
  data: CartData,
  rules: readonly GiftRule[],
  config: CalcConfig,
): { data: CartData; changes: GiftChanges | null } {
  const own = data.lines.filter(({ customPrice }) => customPrice == null)
  const given = data.lines.filter(({ customPrice }) => customPrice != null)
  if (data.cart.draft || (rules.length === 0 && given.length === 0)) return { data, changes: null }
  const { lines } = priceLines({ ...data, lines: own }, config)
  const foreign = data.defaultCurrency !== undefined && data.cart.currency !== data.defaultCurrency
  const earned = rules.filter(
    (rule) => !(rule.basis === "amount" && foreign) && earns(rule, lines, config.now),
  )
  const kept: CartLineData[] = []
  for (const line of given) {
    const rule = earned.find(({ lineKey }) => lineKey === line.lineKey)
    const right = rule?.variantId === line.variantId && line.quantity === 1
    if (right && line.sellable !== false && inStock(data, [...own, ...kept, line], line)) {
      // one piece is one piece, whatever the smallest order of it is
      kept.push({ ...line, gift: true, minOrderQty: null, orderMultiple: null })
    }
  }
  const has = new Set(given.map(({ lineKey, variantId }) => `${lineKey}:${variantId}`))
  const add = earned.filter(({ lineKey, variantId }) => !has.has(`${lineKey}:${variantId}`))
  const keptIds = new Set(kept.map(({ id }) => id))
  const remove = given.flatMap(({ id }) => (keptIds.has(id) ? [] : [id]))
  return {
    data: { ...data, lines: [...own, ...kept] },
    changes: add.length + remove.length > 0 ? { add, remove } : null,
  }
}
