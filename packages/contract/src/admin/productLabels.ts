import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const labels = z.array(z.string())

/** `admin.products.labels`: vendors, types, tags and Google categories already in use. */
export const adminProductsLabels = adminProcedure("products:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List the vendors, product types, tags and Google categories that products already use.",
    }),
  )
  .output(z.object({ vendors: labels, types: labels, tags: labels, categories: labels }))
