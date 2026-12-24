import { z } from "zod"
import { procedure } from "../shared/procedure"

/** Counts one opened page for the shop's reports; nothing that names the visitor is kept. */
export const shopVisits = {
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
        /** Set on the first page of a search. */
        search: z.object({ term: z.string().min(1).max(200), found: z.boolean() }).optional(),
      }),
    )
    .output(z.object({ ok: z.literal(true) })),
}
