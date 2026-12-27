import { z } from "zod"
import type { ConditionDef } from "../../types"
import { matchesFilter, type ProductFilter, productFilterArgs } from "./containsProducts"

/** The promotion-eligible lines, or those matching the filter, cost at least `amount` (minor units). */
export const minAmount: ConditionDef<ProductFilter & { amount: number }> = {
  code: "minAmount",
  fixedAmount: true,
  args: productFilterArgs.extend({ amount: z.number().int().min(0) }),
  check: (args, view) =>
    view.lines.filter((l) => matchesFilter(l, args)).reduce((n, l) => n + l.amount, 0) >=
    args.amount,
}
