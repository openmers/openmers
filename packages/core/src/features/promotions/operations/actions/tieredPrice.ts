import { z } from "zod"
import { type ActionDef, type ActionState, type Discount, percentOf } from "../../types"
import { matchesFilter, type ProductFilter } from "../conditions/containsProducts"

const ids = z.array(z.number().int().positive()).min(1).optional()
const money = z.number().int().min(1).optional()

const tier = z
  .object({
    quantity: z.number().int().min(1).max(10_000),
    /** Percent off every unit. */
    bp: z.number().int().min(1).max(10_000).optional(),
    /** Off each unit. */
    amount: money,
    /** What `quantity` units cost together; units beyond full packs keep their price. */
    price: money,
    /** How many of every `quantity` units, the cheapest ones, cost nothing. */
    free: z.number().int().min(1).max(10_000).optional(),
  })
  .refine((t) => [t.bp, t.amount, t.price, t.free].filter((v) => v !== undefined).length <= 1, {
    message: "give one of bp, amount, price or free",
  })
  .refine((t) => t.free === undefined || t.free < t.quantity, {
    message: "free has to be less than quantity",
  })
type Tier = z.infer<typeof tier>

type Args = ProductFilter & {
  exceptProductIds?: number[]
  /** product: every product counts by itself; all: units of all of them together. */
  per: "product" | "all"
  tiers: Tier[]
  /** With `bp` or `amount`: only so many units of a product get it, the others keep their price. */
  maxUnits?: number
}
type Entry = ActionState["lines"][number]

/** Splits `total` over lines by weight; the rounding rest goes to the first ones that have room. */
function spread(total: number, parts: { entry: Entry; weight: number; room: number }[]) {
  const sum = parts.reduce((n, { weight }) => n + weight, 0)
  if (sum === 0) return []
  const given = parts.map(({ weight, room }) =>
    Math.min(room, Number((BigInt(total) * BigInt(weight)) / BigInt(sum))),
  )
  let rest = total - given.reduce((n, amount) => n + amount, 0)
  return parts.map(({ entry, room }, index) => {
    const more = Math.min(rest, room - (given[index] ?? 0))
    rest -= more
    return { entry, amount: (given[index] ?? 0) + more }
  })
}

/** Takes the first `count` units of the lines, in their order. */
function units(lines: Entry[], count: number) {
  let left = count
  return lines.flatMap((entry) => {
    const n = Math.min(left, entry.line.quantity)
    left -= n
    const weight = Math.round((entry.remaining * n) / entry.line.quantity)
    return n > 0 ? [{ entry, weight, room: weight, count: n }] : []
  })
}

const unit = ({ line }: Entry) => line.amount / line.quantity

function discount(lines: Entry[], { quantity, bp, amount, price, free }: Tier, most = Infinity) {
  if (bp !== undefined) {
    return units(lines, most).map(({ entry, weight }) => ({ entry, amount: percentOf(weight, bp) }))
  }
  if (amount !== undefined) {
    return units(lines, most).map(({ entry, weight, count }) => ({
      entry,
      amount: Math.min(weight, amount * count),
    }))
  }
  const packs = Math.floor(lines.reduce((n, { line }) => n + line.quantity, 0) / quantity)
  if (free !== undefined) {
    const cheapest = [...lines].sort((a, b) => unit(a) - unit(b))
    return units(cheapest, packs * free).map(({ entry, weight }) => ({ entry, amount: weight }))
  }
  if (price === undefined) return []
  // the dearest units go into the packs, so the buyer saves the most
  const packed = units(
    [...lines].sort((a, b) => unit(b) - unit(a)),
    packs * quantity,
  )
  const cost = packed.reduce((n, { weight }) => n + weight, 0)
  return spread(Math.max(0, cost - packs * price), packed)
}

/** The more units, the better the price: of the steps the cart reaches, the highest holds. */
export const tieredPrice: ActionDef<Args> = {
  code: "tieredPrice",
  fixedAmount: ({ tiers }) => tiers.some((t) => t.amount !== undefined || t.price !== undefined),
  args: z.object({
    productIds: ids,
    variantIds: ids,
    collectionIds: ids,
    exceptProductIds: ids,
    per: z.enum(["product", "all"]).default("product"),
    tiers: z.array(tier).min(1).max(10),
    maxUnits: z.number().int().min(1).max(10_000).optional(),
  }) as z.ZodType<Args>,
  run: (args, state) => {
    const groups = new Map<number, Entry[]>()
    for (const entry of state.lines) {
      const { line } = entry
      if (line.quantity <= 0 || !matchesFilter(line, args)) continue
      if (args.exceptProductIds?.includes(line.productId)) continue
      const group = args.per === "all" ? 0 : line.productId
      groups.set(group, [...(groups.get(group) ?? []), entry])
    }
    const steps = [...args.tiers].sort((a, b) => b.quantity - a.quantity)
    return [...groups.values()].flatMap((lines): Discount[] => {
      const quantity = lines.reduce((n, { line }) => n + line.quantity, 0)
      const reached = steps.find((step) => step.quantity <= quantity)
      if (!reached) return []
      return discount(lines, reached, args.maxUnits)
        .filter(({ amount }) => amount > 0)
        .map(({ entry, amount }) => ({ target: "line", lineKey: entry.line.key, amount }))
    })
  },
}
