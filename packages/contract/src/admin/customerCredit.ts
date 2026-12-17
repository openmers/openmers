import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Admin customer store credit (ledger, balance and manual adjustment).

const id = z.string().min(1).max(64)
const reason = z.string().trim().min(1).max(200)

export const customerCreditEntrySchema = z.object({
  id: z.string(),
  amount: z.number().int(),
  currency: z.string(),
  reason: z.string(),
  createdAt: z.number().int(),
})

export const adminCustomersCreditGet = adminProcedure("customers:read")
  .meta(agentTool({ risk: "read", summary: "Read a customer's store credit balance and ledger." }))
  .input(z.object({ customerId: id }))
  .output(
    z.object({
      balance: z.number().int(),
      currency: z.string(),
      entries: z.array(customerCreditEntrySchema),
    }),
  )

export const adminCustomersCreditAdjust = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Adjust a customer's store credit by a signed amount in minor units; reasons are required and the balance cannot go negative.",
    }),
  )
  .input(z.object({ customerId: id, amount: z.number().int(), reason }))
  .output(
    z.object({
      balance: z.number().int(),
      entry: customerCreditEntrySchema,
    }),
  )

export const adminCustomersCredit = {
  get: adminCustomersCreditGet,
  adjust: adminCustomersCreditAdjust,
}
