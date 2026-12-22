import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { shopImage } from "../shop/catalog"

const id = z.string().trim().min(1).max(64)
const output = z.object({
  publicId: z.string(),
  /** Display order; the first image is the one lists and search show. */
  images: z.array(z.object({ id: z.string(), fileName: z.string().nullable(), image: shopImage })),
})

/** `admin.products.media.get`: the product's own images (not those of a variant or option value). */
export const adminProductsMediaGet = adminProcedure("products:read")
  .meta(agentTool({ risk: "read", summary: "List a product's images in display order." }))
  .input(z.object({ publicId: id }))
  .output(output)

/** `admin.products.media.set`: replaces them with images of the media library. */
export const adminProductsMediaSet = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Replace a product's images with media library image ids, in display order; the first is the main image.",
    }),
  )
  .input(z.object({ publicId: id, mediaIds: z.array(id).max(50) }))
  .output(output)

export const adminProductsMedia = { get: adminProductsMediaGet, set: adminProductsMediaSet }
