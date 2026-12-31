import { z } from "zod"
import { type ActionDef, type ActionState, type Discount, percentOf } from "../../types"

type Args = {
  /** Products that belong together, and how many of each; the two lists go side by side. */
  setProductIds: number[]
  setQuantities: number[]
  /** Percent or an amount off a whole set, or what the set costs; exactly one of the three. */
  bp?: number
  amount?: number
  price?: number
}

/** Products bought together cost less; what is left over of a full set keeps its price. */
export const productSet: ActionDef<Args> = {
  code: "productSet",
  fixedAmount: ({ amount, price }) => amount !== undefined || price !== undefined,
  args: z
    .object({
      setProductIds: z.array(z.number().int().positive()).min(1).max(20),
      setQuantities: z.array(z.number().int().min(1).max(100)).min(1).max(20),
      bp: z.number().int().min(1).max(10_000).optional(),
      amount: z.number().int().min(1).optional(),
      price: z.number().int().min(1).optional(),
    })
    .refine((args) => args.setProductIds.length === args.setQuantities.length, {
      message: "setProductIds and setQuantities need the same length",
    })
    .refine((a) => [a.bp, a.amount, a.price].filter((v) => v !== undefined).length === 1, {
      message: "give one of bp, amount or price",
    }),
  run: (args, state) => {
    const linesOf = (productId: number) =>
      state.lines.filter(({ line }) => line.productId === productId && line.quantity > 0)
    const sets = Math.min(
      ...args.setProductIds.map((productId, index) =>
        Math.floor(
          linesOf(productId).reduce((n, { line }) => n + line.quantity, 0) /
            (args.setQuantities[index] ?? 1),
        ),
      ),
    )
    if (sets === 0) return []
    const parts = args.setProductIds.flatMap((productId, index) => {
      let left = sets * (args.setQuantities[index] ?? 1)
      return linesOf(productId).flatMap((entry: ActionState["lines"][number]) => {
        const n = Math.min(left, entry.line.quantity)
        left -= n
        const cost = Math.round((entry.remaining * n) / entry.line.quantity)
        return n > 0 ? [{ entry, cost }] : []
      })
    })
    const cost = parts.reduce((n, part) => n + part.cost, 0)
    const total =
      args.bp !== undefined
        ? percentOf(cost, args.bp)
        : Math.min(
            cost,
            args.amount !== undefined
              ? args.amount * sets
              : Math.max(0, cost - (args.price ?? 0) * sets),
          )
    let rest = total
    return parts.flatMap(({ entry, cost: own }, index): Discount[] => {
      const share =
        index === parts.length - 1
          ? Math.min(rest, own)
          : Number((BigInt(total) * BigInt(own)) / BigInt(cost || 1))
      rest -= share
      return share > 0 ? [{ target: "line", lineKey: entry.line.key, amount: share }] : []
    })
  },
}
