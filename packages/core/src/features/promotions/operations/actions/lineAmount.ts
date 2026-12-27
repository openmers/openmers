import { z } from "zod"
import { allocateOrderDiscount } from "../../../tax/calc/allocateOrderDiscount"
import type { ActionDef, Discount } from "../../types"
import {
  matchesFilter,
  type ProductFilter,
  productFilterArgs,
} from "../conditions/containsProducts"

/**
 * `amount` off each unit of the lines matching the filter, or `oncePerOrder` spread across them; clipped
 * to what is left of a line.
 */
export const lineAmount: ActionDef<ProductFilter & { amount: number; oncePerOrder?: boolean }> = {
  code: "lineAmount",
  fixedAmount: true,
  args: productFilterArgs.extend({
    amount: z.number().int().min(1),
    oncePerOrder: z.boolean().optional(),
  }),
  run: (args, state) => {
    const lines = state.lines.filter((s) => matchesFilter(s.line, args))
    const shares = args.oncePerOrder
      ? allocateOrderDiscount(
          args.amount,
          lines.map((s) => s.remaining),
        )
      : lines.map((s) => Math.min(s.remaining, args.amount * s.line.quantity))
    return lines.map(
      (s, i): Discount => ({ target: "line", lineKey: s.line.key, amount: shares[i] ?? 0 }),
    )
  },
}
