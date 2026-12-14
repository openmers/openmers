import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { pageSchema } from "../shared/pagination"

// Admin companies (02-sirket-hesaplari sections 1-2): global records, so every route also requires
// global access in the handler. Reads and writes reuse the existing customers permissions.

const id = z.string().min(1).max(64)
const role = z.enum(["admin", "buyer", "approver", "viewer"])
const status = z.enum(["pending", "approved", "suspended"])

export const adminCompanySummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  taxId: z.string().nullable(),
  taxIdType: z.string().nullable(),
  status,
  paymentTermsDays: z.number().int().nullable(),
  version: z.number().int(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

export const adminCompanyMemberSchema = z.object({
  id: z.string(),
  customerId: z.string(),
  email: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  role,
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const companyDetailSchema = adminCompanySummarySchema.extend({
  members: z.array(adminCompanyMemberSchema),
})

const taxId = z.string().trim().min(1).max(32)
const taxIdType = z.string().trim().min(2).max(16)
const paymentTermsDays = z.number().int().min(0).max(3650)

export const adminCompaniesList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List companies newest first; search by name or tax id and filter by status.",
    }),
  )
  .input(
    z.object({
      cursor: z.string().min(1).max(512).optional(),
      limit: z.number().int().min(1).max(100).optional(),
      q: z.string().trim().max(100).optional(),
      status: status.optional(),
    }),
  )
  .output(pageSchema(adminCompanySummarySchema))

export const adminCompaniesGet = adminProcedure("customers:read")
  .meta(agentTool({ risk: "read", summary: "Read one company with its members." }))
  .input(z.object({ id }))
  .output(z.object({ company: companyDetailSchema }))

export const adminCompaniesCreate = adminProcedure("customers:write")
  .meta(agentTool({ risk: "write", summary: "Create a company; the default status is pending." }))
  .input(
    z.object({
      name: z.string().trim().min(1).max(200),
      taxId: taxId.optional(),
      taxIdType: taxIdType.optional(),
      paymentTermsDays: paymentTermsDays.optional(),
      status: status.optional(),
    }),
  )
  .output(z.object({ ok: z.literal(true), id: z.string(), version: z.number().int() }))

export const adminCompaniesUpdate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Update a company's name, tax fields, payment terms or status with a version check.",
    }),
  )
  .input(
    z.object({
      id,
      version: z.number().int().nonnegative(),
      patch: z.object({
        name: z.string().trim().min(1).max(200).optional(),
        taxId: taxId.nullable().optional(),
        taxIdType: taxIdType.nullable().optional(),
        paymentTermsDays: paymentTermsDays.nullable().optional(),
        status: status.optional(),
      }),
    }),
  )
  .output(z.object({ ok: z.literal(true), id: z.string(), version: z.number().int() }))

export const adminCompaniesAddMember = adminProcedure("customers:write")
  .meta(agentTool({ risk: "write", summary: "Add an existing customer to a company with a role." }))
  .input(z.object({ id, customerId: id, role }))
  .output(z.object({ ok: z.literal(true), id: z.string() }))

export const adminCompaniesUpdateMember = adminProcedure("customers:write")
  .meta(agentTool({ risk: "write", summary: "Change a company member's role." }))
  .input(z.object({ id, memberId: id, role }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCompaniesRemoveMember = adminProcedure("customers:write")
  .meta(
    agentTool({ risk: "destructive", summary: "Remove a customer's membership from a company." }),
  )
  .input(z.object({ id, memberId: id }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCompanies = {
  list: adminCompaniesList,
  get: adminCompaniesGet,
  create: adminCompaniesCreate,
  update: adminCompaniesUpdate,
  addMember: adminCompaniesAddMember,
  updateMember: adminCompaniesUpdateMember,
  removeMember: adminCompaniesRemoveMember,
}
