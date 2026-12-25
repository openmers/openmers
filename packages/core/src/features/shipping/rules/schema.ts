import { z } from "zod"
import { postalCodesSchema } from "../eligibility/limits"

const id = z.string().min(1).max(64)

/** Every condition that is given has to hold; none at all is always true. */
const conditionsSchema = z.object({
  /** ISO 3166 codes of the delivery address. */
  countries: z
    .array(z.string().regex(/^[A-Z]{2}$/))
    .max(250)
    .optional(),
  postalCodes: postalCodesSchema.optional(),
  /** Amount of the items after discounts, both ends included, in the channel's default currency. */
  minOrder: z.number().int().min(0).optional(),
  maxOrder: z.number().int().min(0).optional(),
  /** Holds when an item of one of these collections is in the cart. */
  collections: z.array(id).max(50).optional(),
})

export const deliveryRuleSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(200),
    enabled: z.boolean(),
    action: z.enum(["hide", "rename", "first", "last"]),
    /** Public ids of the methods it changes. */
    methods: z.array(id).min(1).max(100),
    /** The other name buyers see. */
    title: z.string().trim().min(1).max(200).optional(),
    when: conditionsSchema,
  })
  .refine((rule) => rule.action !== "rename" || rule.title, {
    message: "a rename rule needs a title",
    path: ["title"],
  })
  .refine(
    ({ when: { minOrder = 0, maxOrder } }) => maxOrder === undefined || minOrder <= maxOrder,
    {
      message: "minOrder is above maxOrder",
      path: ["when", "minOrder"],
    },
  )

export type DeliveryRule = z.infer<typeof deliveryRuleSchema>
