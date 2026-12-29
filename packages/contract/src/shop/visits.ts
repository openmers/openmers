import { z } from "zod"
import { procedure } from "../shared/procedure"

export const shopVisits = {
  /**
   * Counts one opened page for the shop's reports; nothing that names the visitor is kept there. The
   * product a signed-in customer opened last is remembered only for an automation that writes about it.
   */
  record: procedure
    .input(
      z.object({
        path: z.string().min(1).max(300),
        step: z.enum(["page", "product", "cart", "checkout", "order"]),
        source: z.string().max(100),
        campaign: z.string().max(100).optional(),
        /** The visitor's browser, told by the storefront server. */
        agent: z.string().max(500),
        country: z
          .string()
          .regex(/^[A-Z]{2}$/)
          .nullable(),
        /** Number of the order just placed: it keeps where its buyer came from. */
        order: z.string().min(1).max(64).optional(),
        /** Product or variant the page shows. */
        item: z.string().min(1).max(40).optional(),
        /** Set on the first page of a search. */
        search: z.object({ term: z.string().min(1).max(200), found: z.boolean() }).optional(),
      }),
    )
    .output(z.object({ ok: z.literal(true) })),
  /** Where the short link `/s/<code>` of a marketing campaign leads; null when there is none. */
  link: procedure
    .input(z.object({ code: z.string().min(1).max(20) }))
    .output(z.object({ to: z.string().nullable() })),
}
