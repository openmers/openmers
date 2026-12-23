import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const rowSchema = z.discriminatedUnion("ok", [
  z.object({
    line: z.number().int().positive(),
    ok: z.literal(true),
    status: z.enum(["created", "updated", "unchanged"]),
    publicId: z.string().nullable(),
  }),
  z.object({
    line: z.number().int().positive(),
    ok: z.literal(false),
    code: z.string(),
    message: z.string().max(500).optional(),
  }),
])

const count = z.number().int().nonnegative()

/** `admin.customers.importCsv`: preview (`dryRun`) or write customer rows of another system. */
export const adminCustomersImportCsv = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Preview or import up to 50 customers from CSV text (email, first name, last name, phone, tags, accepts marketing, address columns). A known customer keeps what it has; only empty fields are filled.",
    }),
  )
  .input(z.object({ csv: z.string().min(1).max(1_000_000), dryRun: z.boolean().optional() }))
  .output(
    z.object({
      dryRun: z.boolean(),
      total: count,
      counts: z.object({ created: count, updated: count, unchanged: count, failed: count }),
      rows: z.array(rowSchema),
    }),
  )
