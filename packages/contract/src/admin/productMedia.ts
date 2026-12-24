import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { shopImage } from "../shop/catalog"

const id = z.string().trim().min(1).max(64)
/** Whose images: those of one option value (`color`, `red`), or the product's own when missing. */
const optionValue = z
  .object({ option: z.string().trim().min(1).max(100), value: z.string().trim().min(1).max(100) })
  .optional()
const output = z.object({
  publicId: z.string(),
  /** Display order; the first image is the one lists and search show. */
  images: z.array(
    z.object({
      id: z.string(),
      fileName: z.string().nullable(),
      /** A video; `image.url` is its address. The storefront shows videos after the pictures. */
      video: z.boolean().optional(),
      image: shopImage,
    }),
  ),
})

/** `admin.products.media.get`: the product's own images, or those of one option value. */
export const adminProductsMediaGet = adminProcedure("products:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List a product's images in display order, or those shown for one option value (a color).",
    }),
  )
  .input(z.object({ publicId: id, optionValue }))
  .output(output)

/** `admin.products.media.set`: replaces them with images of the media library. */
export const adminProductsMediaSet = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Replace a product's images and videos with media library ids, in display order; the first is the main image. With optionValue they replace the images shown when that value (a color) is chosen.",
    }),
  )
  .input(z.object({ publicId: id, optionValue, mediaIds: z.array(id).max(50) }))
  .output(output)

export const adminProductsMedia = { get: adminProductsMediaGet, set: adminProductsMediaSet }
