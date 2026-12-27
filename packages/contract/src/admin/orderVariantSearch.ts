import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const orderVariantSearchItemSchema = z.object({
  publicId: z.string(),
  sku: z.string(),
  productName: z.string(),
  variantName: z.string(),
  price: z.number().int().nullable(),
  currency: z.string(),
  /** The first picture of its product. */
  thumbnailUrl: z.string().nullable(),
})

/** Search variants sold in the channel by SKU or product name; stock is not required. */
export const adminOrdersSearchVariants = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Search variants sold in the channel by SKU or product name, including ones without stock.",
    }),
  )
  .input(
    z.object({
      q: z.string().trim().min(1).max(100),
      limit: z.number().int().min(1).max(50).optional(),
    }),
  )
  .output(z.object({ items: z.array(orderVariantSearchItemSchema) }))
