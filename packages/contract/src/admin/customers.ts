import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { pageSchema } from "../shared/pagination"
import {
  adminCustomersContact,
  adminCustomersDeleteAddress,
  adminCustomersSaveAddress,
  adminCustomersSetMarketing,
  adminCustomersSetWhatsapp,
  adminCustomersStopTelegram,
  adminCustomersUpdate,
} from "./customerContact"
import { adminCustomersCreate } from "./customerCreate"
import { adminCustomersExportData } from "./customerExport"
import { adminCustomersImportCsv } from "./customerImport"
import { adminCustomersMerge, adminCustomersMergePreview } from "./customerMerge"
import { adminCustomersNotes } from "./customerNotes"
import { adminCustomersTagsBulk } from "./customerTagsBulk"

// Admin customers: channel-scoped, newest first, email/name/phone search, GDPR erasure.

const id = z.string().min(1).max(64)
const ok = z.literal(true)

export const adminCustomerSummarySchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  phone: z.string().nullable(),
  state: z.string(),
  createdAt: z.number().int(),
})

const customerOrderSchema = z.object({
  id: z.string(),
  number: z.string(),
  placedAt: z.number().int(),
  state: z.string(),
  totalGross: z.number().int(),
})

export const adminCustomerProfileSchema = adminCustomerSummarySchema.extend({
  groups: z.array(z.string()),
  tags: z.array(z.string()),
  addressCount: z.number().int().nonnegative(),
  defaultAddressCount: z.number().int().nonnegative(),
  orderCount: z.number().int().nonnegative(),
  paidTotal: z.number().int().nonnegative(),
  currency: z.string(),
  lastOrders: z.array(customerOrderSchema),
  /** Pending erasure request; the retention sweep anonymizes 10 days later unless held. */
  deletionRequestedAt: z.number().int().nullable(),
  legalHold: z.boolean(),
  /** Set when the address hard-bounced; delivery skips it until cleared. */
  emailBouncedAt: z.number().int().nullable(),
})

export const adminCustomersList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List customers with their orders and spending, newest first or sorted; search by name, email or phone.",
    }),
  )
  .input(
    z.object({
      cursor: z.string().min(1).max(512).optional(),
      limit: z.number().int().min(1).max(100).optional(),
      q: z.string().trim().max(100).optional(),
      state: z.enum(["active", "disabled", "anonymized"]).optional(),
      tag: z.string().trim().max(40).optional(),
      sort: z.enum(["created", "orders", "spent", "lastOrder"]).optional(),
      /** Smallest or oldest first. */
      ascending: z.boolean().optional(),
    }),
  )
  .output(
    pageSchema(
      adminCustomerSummarySchema.extend({
        orderCount: z.number().int(),
        /** Paid orders in `currency`, minor units. */
        paidTotal: z.number().int(),
        currency: z.string(),
        lastOrderAt: z.number().int().nullable(),
      }),
    ),
  )

export const adminCustomersGet = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Read one customer profile with groups and recent orders.",
    }),
  )
  .input(z.object({ id }))
  .output(z.object({ customer: adminCustomerProfileSchema, manageable: z.boolean() }))

export const adminCustomersAnonymize = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Erase a customer's personal data and linked account; orders are retained.",
    }),
  )
  .input(z.object({ id }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomersClearBounce = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Clear a customer's e-mail bounce mark so delivery may try the address again; consent is unchanged.",
    }),
  )
  .input(z.object({ id }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomersDisable = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Disable a customer account, revoke its sessions and block sign-in.",
    }),
  )
  .input(z.object({ id }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomersEnable = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Re-enable a disabled customer account so it can sign in again.",
    }),
  )
  .input(z.object({ id }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

export const adminCustomersSetLegalHold = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Set or clear a customer's legal hold; while on, erasure is refused.",
    }),
  )
  .input(z.object({ id, on: z.boolean() }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

const tagValue = z.string().trim().min(1).max(40)

export const adminCustomersTagsAdd = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Add a tag to a customer (trimmed, lowercase, idempotent).",
    }),
  )
  .input(z.object({ customerId: id, tag: tagValue }))
  .output(z.object({ ok, added: z.boolean() }))

export const adminCustomersTagsRemove = adminProcedure("customers:write")
  .meta(agentTool({ risk: "write", summary: "Remove a tag from a customer (idempotent)." }))
  .input(z.object({ customerId: id, tag: tagValue }))
  .output(z.object({ ok, removed: z.boolean() }))

export const adminCustomersTagsList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List the channel's customer tags with customer counts, most used first.",
    }),
  )
  .input(z.object({}))
  .output(
    z.object({
      items: z.array(z.object({ tag: z.string(), customerCount: z.number().int().nonnegative() })),
    }),
  )

export const adminCustomersTagsRename = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Rename a customer tag in the channel; merges into an existing tag.",
    }),
  )
  .input(z.object({ from: tagValue, to: tagValue }))
  .output(
    z.object({
      changed: z.number().int().nonnegative(),
      skipped: z.number().int().nonnegative(),
    }),
  )

const adminCustomersTags = {
  add: adminCustomersTagsAdd,
  remove: adminCustomersTagsRemove,
  list: adminCustomersTagsList,
  rename: adminCustomersTagsRename,
  bulk: adminCustomersTagsBulk,
}

export const adminCustomers = {
  list: adminCustomersList,
  get: adminCustomersGet,
  create: adminCustomersCreate,
  contact: adminCustomersContact,
  update: adminCustomersUpdate,
  saveAddress: adminCustomersSaveAddress,
  deleteAddress: adminCustomersDeleteAddress,
  setMarketing: adminCustomersSetMarketing,
  setWhatsapp: adminCustomersSetWhatsapp,
  stopTelegram: adminCustomersStopTelegram,
  importCsv: adminCustomersImportCsv,
  mergePreview: adminCustomersMergePreview,
  merge: adminCustomersMerge,
  anonymize: adminCustomersAnonymize,
  clearBounce: adminCustomersClearBounce,
  disable: adminCustomersDisable,
  enable: adminCustomersEnable,
  setLegalHold: adminCustomersSetLegalHold,
  exportData: adminCustomersExportData,
  notes: adminCustomersNotes,
  tags: adminCustomersTags,
}
