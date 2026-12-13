import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const publicIdSchema = z.string().trim().min(1).max(64)

/** `admin.collections.reorderProducts`: moves one member product to a 0-based place in the order. */
export const adminCollectionsReorderProducts = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      name: "collections_reorder_products",
      summary: "Move a product to a position (0 = first) in a manual collection's order.",
    }),
  )
  .input(
    z.object({
      publicId: publicIdSchema,
      productPublicId: publicIdSchema,
      position: z.number().int().min(0),
    }),
  )
  .output(
    z.object({
      ok: z.literal(true),
      publicId: z.string(),
      productPublicIds: z.array(z.string()),
    }),
  )
