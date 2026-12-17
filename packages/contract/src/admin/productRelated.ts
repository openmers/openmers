import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const productIdSchema = z.string().trim().min(1).max(64)
const relatedProductIdsSchema = z.array(productIdSchema).max(12)

const relatedProductsSchema = z.object({
  publicId: z.string(),
  relatedProductIds: z.array(z.string()),
})

/** `admin.products.related.get`: related (cross-sell) product ids in display order. */
export const adminProductsRelatedGet = adminProcedure("products:read")
  .meta(agentTool({ risk: "read", summary: "List a product's related (cross-sell) products." }))
  .input(z.object({ publicId: productIdSchema }))
  .output(relatedProductsSchema)

/** `admin.products.related.set`: replace the related products (max 12, ordered). */
export const adminProductsRelatedSet = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Replace a product's related (cross-sell) products, up to 12 in display order.",
    }),
  )
  .input(z.object({ publicId: productIdSchema, relatedProductIds: relatedProductIdsSchema }))
  .output(relatedProductsSchema)

export const adminProductsRelated = {
  get: adminProductsRelatedGet,
  set: adminProductsRelatedSet,
}
