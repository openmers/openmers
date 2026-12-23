import { z } from "zod"

/** Prefix and suffix rules keep every order number different (see `orderNumber`). */
export const checkoutOptionsSchema = z.object({
  tipping: z.boolean(),
  /** Tips offered at checkout, in percent; a shopper can always type an amount. */
  tipPercents: z.array(z.number().int().min(1).max(100)).max(4),
  /** Most pieces of one variant a shopper can put in the cart; `null` is no limit. */
  maxQuantity: z.number().int().min(1).max(9999).nullable(),
  orderPrefix: z
    .string()
    .regex(/^([A-Za-z0-9_-]{0,15}[A-Za-z_-])?$/, "letters, digits, - and _, not ending in a digit")
    .refine((value) => !/\d{4}-$/.test(value), "must not end like a year"),
  orderSuffix: z.string().regex(/^[A-Za-z_-]{0,16}$/, "letters, - and _ only"),
  /** The number carries the year and starts again with it. */
  orderYearly: z.boolean(),
})
export type CheckoutOptions = z.infer<typeof checkoutOptionsSchema>
