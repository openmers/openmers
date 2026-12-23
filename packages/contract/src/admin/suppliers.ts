import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { cursorInputSchema, pageSchema } from "../shared/pagination"

const id = z.string().min(1).max(64)
const text = (max: number) => z.string().trim().max(max).nullish()
const ref = z.object({ id, version: z.number().int().min(0) })
const ok = z.object({ ok: z.literal(true) })

const fields = z.object({
  name: z.string().trim().min(1).max(200),
  contactName: text(200),
  email: z.union([z.email().max(254), z.literal("")]).nullish(),
  phone: text(40),
  address: text(500),
  note: text(1000),
})

/** `admin.suppliers.*`: who the shop buys its goods from; shared by all channels. */
export const adminSuppliers = {
  list: adminProcedure("stock:read")
    .meta(agentTool({ risk: "read", summary: "List the shop's suppliers." }))
    .input(cursorInputSchema.extend({ q: z.string().trim().max(100).optional() }))
    .output(
      pageSchema(
        z.object({
          id: z.string(),
          name: z.string(),
          contactName: z.string().nullable(),
          email: z.string().nullable(),
          phone: z.string().nullable(),
          address: z.string().nullable(),
          note: z.string().nullable(),
          version: z.number().int(),
        }),
      ),
    ),
  create: adminProcedure("stock:write")
    .meta(agentTool({ risk: "write", summary: "Add a supplier." }))
    .input(fields)
    .output(ok.extend({ id: z.string() })),
  update: adminProcedure("stock:write")
    .meta(agentTool({ risk: "write", summary: "Replace a supplier's details." }))
    .input(fields.extend(ref.shape))
    .output(ok),
  delete: adminProcedure("stock:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Delete a supplier; past purchase orders keep its name.",
      }),
    )
    .input(ref)
    .output(ok),
}
