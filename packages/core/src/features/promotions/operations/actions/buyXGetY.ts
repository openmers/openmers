import { z } from "zod"
import { type ActionDef, type ActionState, type Discount, percentOf } from "../../types"
import { matchesFilter, type ProductFilter } from "../conditions/containsProducts"

const ids = z.array(z.number().int().positive()).min(1).optional()
const count = z.number().int().min(1).max(10_000)

type Args = {
  buyProductIds?: number[]
  buyVariantIds?: number[]
  buyCollectionIds?: number[]
  /** Units to buy, or what they have to cost; exactly one of the two. */
  buyQuantity?: number
  buyAmount?: number
  getProductIds?: number[]
  getVariantIds?: number[]
  getCollectionIds?: number[]
  getQuantity: number
  /** Percent off the units got (10000 = free), or an amount off each; exactly one of the two. */
  bp?: number
  amount?: number
  /** How many times it can repeat in one order. */
  maxUses?: number
}

type Line = ActionState["lines"][number] & { left: number; unit: number; got: number }

/** Takes up to `count` units, in the order given; returns how many it got and what they cost. */
function take(lines: Line[], wanted: { count?: number; amount?: number }) {
  const taken: [Line, number][] = []
  let [units, cost] = [0, 0]
  const missing = () =>
    wanted.count === undefined ? (wanted.amount ?? 0) - cost : wanted.count - units
  for (const line of lines) {
    if (missing() <= 0) break
    const need = wanted.count === undefined ? Math.ceil(missing() / (line.unit || 1)) : missing()
    const n = Math.min(line.left, need)
    if (n === 0) continue
    line.left -= n
    units += n
    cost += n * line.unit
    taken.push([line, n])
  }
  return { taken, enough: missing() <= 0 }
}

/**
 * Buy X, get Y: for every full "buy" in the cart, up to `getQuantity` other units get the discount. A
 * unit counts once, as bought or as got. The dearest units count as bought and the cheapest are got.
 */
export const buyXGetY: ActionDef<Args> = {
  code: "buyXGetY",
  fixedAmount: (args) => args.buyAmount !== undefined || args.amount !== undefined,
  args: z
    .object({
      buyProductIds: ids,
      buyVariantIds: ids,
      buyCollectionIds: ids,
      buyQuantity: count.optional(),
      buyAmount: z.number().int().min(1).optional(),
      getProductIds: ids,
      getVariantIds: ids,
      getCollectionIds: ids,
      getQuantity: count,
      bp: z.number().int().min(1).max(10_000).optional(),
      amount: z.number().int().min(1).optional(),
      maxUses: count.optional(),
    })
    .refine((args) => (args.buyQuantity === undefined) !== (args.buyAmount === undefined), {
      message: "give either buyQuantity or buyAmount",
    })
    .refine((args) => (args.bp === undefined) !== (args.amount === undefined), {
      message: "give either bp or amount",
    }),
  run: (args, state) => {
    const buy: ProductFilter = {
      productIds: args.buyProductIds,
      variantIds: args.buyVariantIds,
      collectionIds: args.buyCollectionIds,
    }
    const get: ProductFilter = {
      productIds: args.getProductIds,
      variantIds: args.getVariantIds,
      collectionIds: args.getCollectionIds,
    }
    const lines: Line[] = state.lines
      .filter(({ line }) => line.quantity > 0)
      .map((entry) => ({
        ...entry,
        left: entry.line.quantity,
        unit: entry.line.amount / entry.line.quantity,
        got: 0,
      }))
    const isGet = (entry: Line) => matchesFilter(entry.line, get)
    const bought = lines
      .filter((entry) => matchesFilter(entry.line, buy))
      // units that cannot be got go first, so they do not use up what can
      .sort((a, b) => Number(isGet(a)) - Number(isGet(b)) || b.unit - a.unit)
    const gettable = lines.filter(isGet).sort((a, b) => a.unit - b.unit)
    const uses = args.maxUses ?? Number.POSITIVE_INFINITY
    for (let use = 0; use < uses; use++) {
      const { enough } = take(bought, { count: args.buyQuantity, amount: args.buyAmount })
      if (!enough) break
      const { taken } = take(gettable, { count: args.getQuantity })
      if (taken.length === 0) break
      for (const [line, n] of taken) line.got += n
    }
    return lines.flatMap((entry): Discount[] => {
      if (entry.got === 0) return []
      // earlier discounts lowered the whole line evenly
      const share = Math.round((entry.remaining * entry.got) / entry.line.quantity)
      const amount =
        args.bp === undefined
          ? Math.min(share, (args.amount ?? 0) * entry.got)
          : percentOf(share, args.bp)
      return [{ target: "line", lineKey: entry.line.key, amount }]
    })
  },
}
