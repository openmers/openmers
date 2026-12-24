import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const count = z.number().int()
const range = z.object({ from: day, to: day })
const totals = z.object({
  visitors: count,
  pageViews: count,
  /** Visitors who opened a product, had a full cart, reached the checkout and ordered. */
  product: count,
  cart: count,
  checkout: count,
  ordered: count,
})

export const adminReportsVisits = adminProcedure("reports:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read visitors per day, how many reached a product, cart, checkout and order, where they came from and which campaign link (utm_campaign) they followed.",
    }),
  )
  .input(range)
  .output(
    range.extend({
      current: totals,
      previous: totals,
      days: z.array(z.object({ day, visitors: count, ordered: count })),
      /** An empty source is a direct visit. */
      sources: z.array(z.object({ source: z.string(), visitors: count, ordered: count })),
      /** By the `utm_campaign` of the link they followed. */
      campaigns: z.array(z.object({ campaign: z.string(), visitors: count, ordered: count })),
      devices: z.array(z.object({ device: z.string(), visitors: count, ordered: count })),
    }),
  )

export const adminReportsLive = adminProcedure("reports:read")
  .meta(agentTool({ risk: "read", summary: "See who is in the shop right now, by step and page." }))
  .input(z.object({}))
  .output(
    z.object({
      visitors: count,
      cart: count,
      checkout: count,
      ordered: count,
      pages: z.array(z.object({ path: z.string(), visitors: count })),
      countries: z.array(z.object({ country: z.string(), visitors: count })),
    }),
  )

export const adminReportsProfit = adminProcedure("reports:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read sales, cost of goods and profit for the range, per currency, with the products that earned most.",
    }),
  )
  .input(range)
  .output(
    range.extend({
      currencies: z.array(
        z.object({
          currency: z.string(),
          sales: count,
          /** The part of `sales` whose cost is known. */
          costedSales: count,
          cost: count,
          profit: count,
          unknownQuantity: count,
          items: z.array(
            z.object({
              name: z.string(),
              sku: z.string(),
              quantity: count,
              sales: count,
              cost: count.nullable(),
              profit: count.nullable(),
            }),
          ),
        }),
      ),
    }),
  )
