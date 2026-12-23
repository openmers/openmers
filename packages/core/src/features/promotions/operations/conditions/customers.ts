import { z } from "zod"
import type { ConditionDef } from "../../types"

/** The buyer is one of these customers; a guest never is. */
export const customers: ConditionDef<{ customerIds: number[] }> = {
  code: "customers",
  args: z.object({ customerIds: z.array(z.number().int().positive()).min(1) }),
  check: (args, view) =>
    view.cart.customerId !== null && args.customerIds.includes(view.cart.customerId),
}
