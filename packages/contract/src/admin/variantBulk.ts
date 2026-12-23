import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { bulkInput, bulkResults } from "../shared/bulk"
import { variantPatchSchema, writeResultSchema } from "./productSchemas"

export const variantUpdateSchema = z.object({
  publicId: z.string().min(1).max(64),
  productPublicId: z.string().min(1).max(64),
  version: z.number().int().min(0),
  patch: variantPatchSchema,
})

/** `admin.products.variants.updateMany`: up to 100 variant patches, one result per entry. */
export const adminVariantsUpdateMany = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Update up to 100 variants in one call, e.g. the same weight or cost for all sizes; per-entry results.",
    }),
  )
  .input(bulkInput(variantUpdateSchema))
  .output(bulkResults(writeResultSchema))
