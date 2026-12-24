import { z } from "zod"
import { productStatusSchema } from "./productSchemas"

/** One row of the admin product list. */
export const productListItemSchema = z.object({
  publicId: z.string(),
  version: z.number().int(),
  status: productStatusSchema,
  /** When the draft goes live by itself; null without a plan. */
  publishAt: z.number().int().nullable().optional(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  name: z.string(),
  slug: z.string(),
  /** True when an active variant has no price in the channel's default list; false without one. */
  hasUnpricedVariant: z.boolean().optional(),
  /** First product asset's ready URL in the current channel; null without one. */
  thumbnailUrl: z.string().nullable().optional(),
  /** Lowest and highest single-unit price in the channel's default list; null without one. */
  price: z
    .object({ min: z.number().int(), max: z.number().int(), currency: z.string() })
    .nullable()
    .optional(),
  variantCount: z.number().int().optional(),
  /** Sellable quantity in the channel; null when no variant tracks stock. */
  available: z.number().int().nullable().optional(),
})
