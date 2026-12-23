import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

/** `admin.products.variants.setComponents`: sell a variant as a set of other variants. */
export const adminVariantsSetComponents = adminProcedure("products:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Make a variant a set (bundle) of other products' variants, or change what is in it. " +
        "The set has its own price; stock is taken from its components and it sells as many as " +
        "the scarcest one allows. The variant must have no stock of its own. An empty list makes " +
        "it an ordinary variant again. A set cannot contain a set.",
    }),
  )
  .input(
    z.object({
      variantId: z.string().min(1).max(64),
      components: z
        .array(
          z.object({
            variantId: z.string().min(1).max(64),
            quantity: z.number().int().min(1).max(999),
          }),
        )
        .max(20),
    }),
  )
  .output(z.object({ ok: z.literal(true), version: z.number().int() }))
