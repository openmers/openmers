import { z } from "zod"
import { adminProcedure, agentTool } from "../shared"
import { optionSchema } from "./productSchemas"

/** `admin.products.setOptions`: the whole option list, conditional on the product's `version`. */
export const adminProductsSetOptions = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set a product's options and their values (send the whole list, keep existing codes). Existing variants take the first value of a new option; createMissing adds a variant for every combination that has none, at the first variant's price and without stock.",
    }),
  )
  .input(
    z.object({
      publicId: z.string().min(1).max(64),
      version: z.number().int().min(0),
      options: z.array(optionSchema).max(20),
      createMissing: z.boolean().optional(),
    }),
  )
  .output(
    z.object({
      ok: z.literal(true),
      publicId: z.string(),
      version: z.number().int(),
      /** Variants added by `createMissing`. */
      created: z.number().int(),
    }),
  )
