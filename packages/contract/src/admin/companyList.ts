import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { pageSchema } from "../shared/pagination"

export const companyStatus = z.enum(["pending", "approved", "suspended"])

export const adminCompanySummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  taxId: z.string().nullable(),
  taxIdType: z.string().nullable(),
  status: companyStatus,
  paymentTermsDays: z.number().int().nullable(),
  priceListId: z.string().nullable(),
  version: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const adminCompanyListItemSchema = adminCompanySummarySchema.extend({
  /** Its first administrator, else its first member. */
  contact: z.object({ email: z.string(), name: z.string().nullable() }).nullable(),
  /** Orders that were not cancelled, and what they came to per currency. */
  orderCount: z.number().int(),
  sales: z.array(z.object({ currency: z.string(), amount: z.number().int() })),
})

export const adminCompaniesList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List companies with contact, orders and sales, newest or most orders first; search by name or tax id and filter by status.",
    }),
  )
  .input(
    z.object({
      cursor: z.string().min(1).max(512).optional(),
      limit: z.number().int().min(1).max(100).optional(),
      q: z.string().trim().max(100).optional(),
      status: companyStatus.optional(),
      sort: z.enum(["created", "orders"]).optional(),
      ascending: z.boolean().optional(),
    }),
  )
  .output(pageSchema(adminCompanyListItemSchema))
