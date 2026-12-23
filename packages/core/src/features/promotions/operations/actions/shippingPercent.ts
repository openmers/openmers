import { z } from "zod"
import { type ActionDef, percentOf } from "../../types"

/** A `bp` basis point discount off the remaining shipping fee (10000 = free shipping); none when it costs more than `maxFee`. */
export const shippingPercent: ActionDef<{ bp: number; maxFee?: number }> = {
  code: "shippingPercent",
  fixedAmount: (args) => args.maxFee !== undefined,
  args: z.object({
    bp: z.number().int().min(1).max(10_000),
    maxFee: z.number().int().min(0).optional(),
  }),
  run: (args, state) =>
    args.maxFee !== undefined && state.shipping > args.maxFee
      ? []
      : [
          {
            target: "shipping",
            amount: Math.min(state.shipping, percentOf(state.shipping, args.bp)),
          },
        ],
}
