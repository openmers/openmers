import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const count = z.number().int()
const range = z.object({ from: day, to: day })

export const reportBreakdownSchema = z.enum([
  "product",
  "collection",
  "vendor",
  "product_type",
  "country",
  "discount",
])

export const adminReportsBreakdown = adminProcedure("reports:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read sales, orders, sold and returned pieces of the range by product, collection, vendor, product type, destination country or discount, per currency. Sales are goods without tax and shipping, after returns.",
    }),
  )
  .input(range.extend({ by: reportBreakdownSchema }))
  .output(
    range.extend({
      by: reportBreakdownSchema,
      currencies: z.array(
        z.object({
          currency: z.string(),
          items: z.array(
            z.object({
              /** Empty when it is not known, such as a product without a vendor. */
              name: z.string(),
              orders: count,
              quantity: count,
              returned: count,
              sales: count,
              /** What the discount took off; `null` for the other groupings. */
              discount: count.nullable(),
            }),
          ),
        }),
      ),
    }),
  )

const terms = z.array(z.object({ term: z.string(), searches: count, misses: count }))

export const adminReportsSearches = adminProcedure("reports:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read what visitors typed in the shop's search: the most searched terms, and the ones that found nothing.",
    }),
  )
  .input(range)
  .output(range.extend({ top: terms, missed: terms }))
