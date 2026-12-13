import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { adminCustomers } from "./customers"

// Admin smart customer groups (11-musteriler §5): read-only rule preview; the core validates the rule.

// Local copy of the customer summary: importing it from `./customers` would be a module cycle.
const previewCustomerSchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  phone: z.string().nullable(),
  state: z.string(),
  createdAt: z.number().int(),
})

export const adminCustomerGroupsPreviewRule = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Preview a smart customer group rule: how many channel customers match and a newest-first sample of up to 10.",
    }),
  )
  .input(
    z.object({
      rule: z
        .record(z.string(), z.unknown())
        .describe(
          'Rule as { all?: Cond[], any?: Cond[] } (nesting depth <= 2, <= 12 conditions); a Cond is a nested group or a leaf such as { field: "orders_count", op: ">=", value: 5 }, { field: "total_paid", currency: "USD", op: ">=", value: 100000 } (minor units), { field: "last_order_at", op: "within_days", value: 30 }, { field: "tag", op: "in", value: ["vip"] }.',
        ),
    }),
  )
  .output(
    z.object({
      count: z.number().int().nonnegative(),
      sample: z.array(previewCustomerSchema),
    }),
  )

export const adminCustomerGroups = {
  previewRule: adminCustomerGroupsPreviewRule,
}

export const adminCustomersWithGroups = { ...adminCustomers, groups: adminCustomerGroups }
