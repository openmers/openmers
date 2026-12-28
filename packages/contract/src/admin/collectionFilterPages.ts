import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

/** `admin.collections.filterPages`: every filter of a collection, with its products and its own page. */
export const adminCollectionsFilterPages = adminProcedure("products:read")
  .meta(
    agentTool({
      risk: "read",
      name: "collections_filter_pages",
      summary:
        "List the filter values shoppers can choose in a collection, how many products each has and the page (child collection) that stands for it in search engines. To give one a page, call collections_create with parentId = this collection, rule { match: 'all', values: [{ facetCode, code }] } and the name people search for. Do it only for values with several products.",
    }),
  )
  .input(z.object({ publicId: z.string().trim().min(1).max(64) }))
  .output(
    z.object({
      /** False on the lowest of the three levels. */
      canAdd: z.boolean(),
      items: z.array(
        z.object({
          facetCode: z.string(),
          facetName: z.string(),
          code: z.string(),
          /** Language → name of the value. */
          names: z.record(z.string(), z.string()),
          productCount: z.number().int(),
          page: z.object({ publicId: z.string(), name: z.string() }).nullable(),
        }),
      ),
    }),
  )
