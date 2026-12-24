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
  priceListId: z.string().nullable(),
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

const addressText = (max: number) => z.string().trim().max(max).nullish()
const addressCountry = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2}$/)
const addressPostalCode = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9 -]{1,10}[A-Za-z0-9]$/)
  .nullish()
const addressPhone = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{6,14}$/)
  .nullish()
export const companyAddressTypes = ["shipping", "billing"] as const
const addressType = z.enum(companyAddressTypes)

/** Shared company address input; field rules mirror the customer address schema in core. */
const companyAddressInput = z.object({
  type: addressType,
  label: addressText(50),
  contactName: addressText(100),
  addressLine1: z.string().trim().min(1).max(200),
  addressLine2: addressText(200),
  city: z.string().trim().min(1).max(100),
  region: addressText(100),
  district: addressText(100),
  postalCode: addressPostalCode,
  country: addressCountry,
  phone: addressPhone,
})

export const adminCompanyAddressSchema = z.object({
  id: z.string(),
  type: addressType,
  label: z.string().nullable(),
  contactName: z.string().nullable(),
  addressLine1: z.string(),
  addressLine2: z.string().nullable(),
  city: z.string(),
  region: z.string().nullable(),
  district: z.string().nullable(),
  postalCode: z.string().nullable(),
  country: z.string(),
  phone: z.string().nullable(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const creditLimit = z.object({
  amount: z.number().int().min(0).max(1_000_000_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
})

const companyDetailSchema = adminCompanySummarySchema.extend({
  /** Most the company may owe on orders paid later; `null` = no limit. */
  creditLimit: creditLimit.nullable(),
  /** What it owes now on orders paid later, per currency. */
  owed: z.array(z.object({ amount: z.number().int(), currency: z.string() })),
  members: z.array(adminCompanyMemberSchema),
  addresses: z.array(adminCompanyAddressSchema),
})

const taxId = z.string().trim().min(1).max(32)
const taxIdType = z.string().trim().min(2).max(16)
const paymentTermsDays = z.number().int().min(0).max(3650)
const priceListId = z.string().min(1).max(64)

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
  .meta(
    agentTool({
      risk: "read",
      summary: "Read one company with its members, credit limit and what it owes.",
    }),
  )
  .input(z.object({ id }))
  .output(z.object({ company: companyDetailSchema }))

export const adminCompaniesForCustomer = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List one customer's company memberships with status and role.",
    }),
  )
  .input(z.object({ customerId: id }))
  .output(
    z.object({
      items: z.array(z.object({ id, name: z.string(), status, role })),
    }),
  )

export const adminCompaniesCreate = adminProcedure("customers:write")
  .meta(agentTool({ risk: "write", summary: "Create a company; the default status is pending." }))
  .input(
    z.object({
      name: z.string().trim().min(1).max(200),
      taxId: taxId.optional(),
      taxIdType: taxIdType.optional(),
      paymentTermsDays: paymentTermsDays.optional(),
      priceListId: priceListId.nullable().optional(),
      status: status.optional(),
    }),
  )
  .output(z.object({ ok: z.literal(true), id: z.string(), version: z.number().int() }))

export const adminCompaniesUpdate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Update a company's name, tax fields, payment terms, credit limit, price list or status with a version check.",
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
        /** Most it may owe on orders paid later, in minor units; `null` removes the limit. */
        creditLimit: creditLimit.nullable().optional(),
        priceListId: priceListId.nullable().optional(),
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

export const adminCompaniesAddAddress = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Add a shipping or billing address to a company's address book (at most 50).",
    }),
  )
  .input(companyAddressInput.extend({ id }))
  .output(z.object({ ok: z.literal(true), id: z.string() }))

export const adminCompaniesUpdateAddress = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Replace one address in a company's address book.",
    }),
  )
  .input(companyAddressInput.extend({ id, addressId: id }))
  .output(z.object({ ok: z.literal(true), id: z.string() }))

export const adminCompaniesRemoveAddress = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Delete one address from a company's address book.",
    }),
  )
  .input(z.object({ id, addressId: id }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCompanies = {
  list: adminCompaniesList,
  get: adminCompaniesGet,
  forCustomer: adminCompaniesForCustomer,
  create: adminCompaniesCreate,
  update: adminCompaniesUpdate,
  addMember: adminCompaniesAddMember,
  updateMember: adminCompaniesUpdateMember,
  removeMember: adminCompaniesRemoveMember,
  addAddress: adminCompaniesAddAddress,
  updateAddress: adminCompaniesUpdateAddress,
  removeAddress: adminCompaniesRemoveAddress,
}
