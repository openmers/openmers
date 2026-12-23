import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const exportInput = z.object({
  kind: z.enum([
    "orders",
    "order_lines",
    "customers",
    "stock",
    "products",
    "low_stock",
    "top_customers",
    "promotions",
  ]),
  from: daySchema.optional(),
  to: daySchema.optional(),
})

/** Queue a CSV export; the file itself is produced later and the link arrives by e-mail. */
export const adminReportsExport = adminProcedure("reports:read")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Queue a CSV export (orders, order lines, customers, stock, products, low stock, top customers or promotions) for this channel; the download link arrives by e-mail.",
    }),
  )
  .input(exportInput)
  .output(z.object({ queued: z.literal(true) }))
