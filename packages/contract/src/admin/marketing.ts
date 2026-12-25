import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Marketing campaigns: short links and QR codes, and what the visitors who followed them did.

const id = z.string().min(1).max(64)
const ref = z.object({ publicId: id })
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const range = z.object({ from: day, to: day })
const count = z.number().int()

const figures = {
  visitors: count,
  /** Visitors with a full cart, and who reached the checkout. */
  cart: count,
  checkout: count,
  orders: count,
  /** Order totals per currency; different currencies are never added up. */
  sales: z.array(z.object({ currency: z.string(), amount: count })),
}

const fields = {
  name: z.string().trim().min(1).max(200),
  also: z
    .array(z.string().trim().min(1).max(100))
    .max(20)
    .describe("Other utm_campaign names counted for this campaign, e.g. those of an ad network."),
  links: z
    .array(
      z.object({
        code: z
          .string()
          .max(20)
          .optional()
          .describe("Of a link that exists; leave it out for a new one."),
        path: z.string().max(500).describe("Page of the shop it leads to, e.g. /products/mug."),
        source: z
          .string()
          .trim()
          .max(100)
          .describe("Where it is shared: instagram, flyer, newsletter."),
      }),
    )
    .max(50)
    .describe("Short links /s/<code>; the ones left out stop working."),
}

export const marketingCampaignSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  /** `utm_campaign` its links carry. */
  code: z.string(),
  also: z.array(z.string()),
  links: z.array(z.object({ code: z.string(), path: z.string(), source: z.string() })),
  createdAt: count,
})

export const adminMarketing = {
  report: adminProcedure("promotions:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List marketing campaigns with their short links, visitors, orders and sales in the range, plus campaign names nobody tracks yet and sales by where buyers came from.",
      }),
    )
    .input(range)
    .output(
      range.extend({
        campaigns: z.array(
          marketingCampaignSchema.extend({
            figures: z.object(figures),
            sources: z.array(z.object({ source: z.string(), ...figures })),
          }),
        ),
        unassigned: z.array(z.object({ code: z.string(), ...figures })),
        /** Empty = direct; null = nobody saw the buyer come (placed by the shop, or by hand). */
        sources: z.array(z.object({ source: z.string().nullable(), ...figures })),
      }),
    ),
  get: adminProcedure("promotions:read")
    .meta(agentTool({ risk: "read", summary: "Read one marketing campaign and its short links." }))
    .input(ref)
    .output(marketingCampaignSchema),
  create: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Create a marketing campaign with short links to share; visitors and orders that come through them are counted.",
      }),
    )
    .input(
      z.object({
        ...fields,
        code: z
          .string()
          .trim()
          .max(100)
          .optional()
          .describe(
            "utm_campaign of its links, fixed from then on; made from the name when left out.",
          ),
      }),
    )
    .output(marketingCampaignSchema),
  update: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "write",
        summary: "Change a marketing campaign's name, short links or the other names it counts.",
      }),
    )
    .input(ref.extend(z.object(fields).partial().shape))
    .output(marketingCampaignSchema),
  delete: adminProcedure("promotions:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Delete a marketing campaign; its short links lead to the home page then.",
      }),
    )
    .input(ref)
    .output(z.object({ ok: z.literal(true) })),
}
