import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { pageSchema } from "../shared/pagination"
import { adminCustomersCredit } from "./customerCredit"
import { adminCustomerSummarySchema, adminCustomers } from "./customers"

// Admin customer groups (11-musteriler §5): manual membership today; smart groups have a rule preview.
// A group is a store-wide record, so rename/delete is restricted to admins whose write is global.

const groupId = z.string().min(1).max(64)
const groupName = z.string().trim().min(1).max(100)
const group = z.object({
  id: groupId,
  name: z.string(),
  description: z.string().nullable(),
  affectsCommerce: z.boolean(),
  /** Members pay no tax. */
  taxExempt: z.boolean(),
  memberCount: z.number().int().nonnegative(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})
/** All customers seen the same way, to tell the share of each group. */
const total = z.number().int().nonnegative()
const cursorInput = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.number().int().min(1).max(100).optional(),
})
const ruleInput = z
  .record(z.string(), z.unknown())
  .describe(
    'Rule as { all?: Cond[], any?: Cond[] } (nesting depth <= 5, <= 12 conditions); a Cond is a nested group or a leaf such as { field: "orders_count", op: ">=", value: 5 }, { field: "total_paid", currency: "USD", op: ">=", value: 100000 } (minor units), { field: "last_order_at", op: "within_days", value: 30 }, { field: "abandoned_cart_at", op: "within_days", value: 30 }, { field: "city", op: "in", value: ["Berlin"] }, { field: "tag", op: "in", value: ["vip"] }.',
  )
const smartGroup = z.object({
  id: groupId,
  name: z.string(),
  description: z.string().nullable(),
  affectsCommerce: z.boolean(),
  rule: z.record(z.string(), z.unknown()),
  ruleVersion: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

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
  .input(z.object({ rule: ruleInput }))
  .output(
    z.object({
      count: z.number().int().nonnegative(),
      sample: z.array(previewCustomerSchema),
    }),
  )

export const adminCustomerGroupsList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List manual customer groups with the member count visible through the request channel and record policy.",
    }),
  )
  .output(z.object({ items: z.array(group), total }))

export const adminCustomerGroupsCreate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Create a manual customer group; `affectsCommerce` lets prices, promotions and tax look at it, `taxExempt` frees its members from tax.",
    }),
  )
  .input(
    z.object({
      name: groupName,
      description: z.string().trim().max(500).nullish(),
      affectsCommerce: z.boolean(),
      /** Members pay no tax; needs `affectsCommerce`. */
      taxExempt: z.boolean().optional(),
      membersOf: groupId
        .optional()
        .describe("Smart group whose members of this moment it starts with."),
    }),
  )
  .output(z.object({ ok: z.literal(true), id: groupId }))

export const adminCustomerGroupsRename = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Rename a manual group, update its description or make its members tax exempt; refused for a channel-bound or record-scoped admin because it is store-wide.",
    }),
  )
  .input(
    z
      .object({
        id: groupId,
        name: groupName.optional(),
        description: z.string().trim().max(500).nullish(),
        taxExempt: z.boolean().optional(),
      })
      .refine(
        ({ name, description, taxExempt }) =>
          name !== undefined || description !== undefined || taxExempt !== undefined,
        "name, description or taxExempt is required",
      ),
  )
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomerGroupsDelete = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Delete a manual group; refused while a promotion, price list or tax rate references it.",
    }),
  )
  .input(z.object({ id: groupId }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomerGroupsSmartList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List smart customer groups with the rule and the preview count visible through the request channel and record policy.",
    }),
  )
  .output(z.object({ items: z.array(smartGroup), total }))

export const adminCustomerGroupsSmartCreate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Create a smart group from a rule; refused for a channel-bound or record-scoped admin because it is store-wide.",
    }),
  )
  .input(
    z.object({
      name: groupName,
      description: z.string().trim().max(500).nullish(),
      rule: ruleInput,
    }),
  )
  .output(z.object({ ok: z.literal(true), id: groupId }))

export const adminCustomerGroupsSmartUpdate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Rename a smart group or replace its rule (ruleVersion increments); refused for a channel-bound or record-scoped admin.",
    }),
  )
  .input(
    z.object({
      id: groupId,
      name: groupName.optional(),
      description: z.string().trim().max(500).nullish(),
      rule: ruleInput.optional(),
    }),
  )
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomerGroupsSmartDelete = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Delete a smart group; refused while a promotion, price list, tax rate or access policy references it.",
    }),
  )
  .input(z.object({ id: groupId }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomerGroupsMembersList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List a manual group's members, newest first, visible through the request channel and record policy.",
    }),
  )
  .input(cursorInput.extend({ id: groupId }))
  .output(pageSchema(adminCustomerSummarySchema))

export const adminCustomerGroupsMembersAdd = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Add a customer to a manual group; a customer outside the admin's scope is refused.",
    }),
  )
  .input(z.object({ id: groupId, customerId: groupId }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomerGroupsMembersRemove = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Remove a customer from a manual group; a customer outside the admin's scope is refused.",
    }),
  )
  .input(z.object({ id: groupId, customerId: groupId }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomerGroups = {
  previewRule: adminCustomerGroupsPreviewRule,
  list: adminCustomerGroupsList,
  create: adminCustomerGroupsCreate,
  rename: adminCustomerGroupsRename,
  delete: adminCustomerGroupsDelete,
  smartList: adminCustomerGroupsSmartList,
  smartCreate: adminCustomerGroupsSmartCreate,
  smartUpdate: adminCustomerGroupsSmartUpdate,
  smartDelete: adminCustomerGroupsSmartDelete,
  members: {
    list: adminCustomerGroupsMembersList,
    add: adminCustomerGroupsMembersAdd,
    remove: adminCustomerGroupsMembersRemove,
  },
}

export const adminCustomersWithGroups = {
  ...adminCustomers,
  groups: adminCustomerGroups,
  credit: adminCustomersCredit,
}
