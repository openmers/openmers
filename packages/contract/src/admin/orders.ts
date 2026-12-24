import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { pageSchema } from "../shared/pagination"
import { orderCursorInput } from "../shop/orders"
import { adminOrdersSetShippingAddress } from "./orderAddress"
import { adminOrdersAmend, adminOrdersAmendPreview } from "./orderAmendment"
import { adminOrdersCreate, adminOrdersCreateOptions } from "./orderCreate"
import { adminOrdersEntitlementsList } from "./orderEntitlements"
import {
  adminOrdersCustomerLink,
  adminOrdersHistory,
  adminOrdersHold,
  adminOrdersRelease,
  adminOrdersResendMessage,
} from "./orderHold"
import { methodMismatchSchema, orderStepSchema } from "./orderSchemas"
import { adminOrderSummarySchema, adminOrdersTags, adminOrderViewSchema } from "./orderTags"
import { adminOrdersSearchVariants } from "./orderVariantSearch"

export * from "./orderAddress"
export * from "./orderAmendment"
export * from "./orderCreate"
export * from "./orderEntitlements"
export * from "./orderHold"
export * from "./orderSchemas"
export * from "./orderVariantSearch"

// Admin orders (07-siparis): channel-scoped, every write audited.

const id = z.string().min(1).max(64)
const ok = z.literal(true)

export const adminOrdersList = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List orders, newest first; filter by customer id, by state and placed-at range (from/to epoch ms), by updatedSince (orders changed since an epoch ms), by toShip (open orders with lines still to be shipped and not on hold), by onHold, by overdue (paid later and past the due date), or search by order number or customer e-mail.",
    }),
  )
  .input(
    orderCursorInput
      .extend({
        state: z.enum(["placed", "completed", "cancelled"]).optional(),
        personalized: z.boolean().optional(),
        /** Only the orders of this customer id. */
        customer: id.optional(),
        /** Only open orders with something left to ship. */
        toShip: z.boolean().optional(),
        /** Only open orders whose shipping is on hold. */
        onHold: z.boolean().optional(),
        /** Only unpaid orders past their due date. */
        overdue: z.boolean().optional(),
        /** Order number prefix, or customer e-mail substring when the admin may read PII. */
        q: z.string().trim().max(100).optional(),
        /** Placed-at range in epoch ms: `from` inclusive, `to` exclusive. */
        from: z.number().int().min(0).optional(),
        to: z.number().int().min(0).optional(),
        /** Only orders changed at or after this epoch ms (`updated_at`). */
        updatedSince: z.number().int().min(0).optional(),
        /** Exact tag on the order (trimmed, lowercase). */
        tag: z.string().trim().max(64).optional(),
      })
      .refine((v) => v.from === undefined || v.to === undefined || v.from <= v.to, {
        message: "from must not be after to",
        path: ["from"],
      }),
  )
  .output(pageSchema(adminOrderSummarySchema))

export const adminOrdersGet = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read one order with its customer, addresses, lines, payments and payment method mismatch warnings.",
    }),
  )
  .input(z.object({ id }))
  .output(z.object({ order: adminOrderViewSchema, paymentWarnings: z.array(methodMismatchSchema) }))

/** Cancellation has its own endpoint (stock release + refunds). */
export const adminOrdersTransition = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Mark an order as completed." }))
  .input(z.object({ id, to: z.literal("completed") }))
  .output(z.object({ ok }))

export const adminOrdersCancel = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "money",
      summary: "Cancel an order, release stock, refund and give uncaptured card amounts back.",
    }),
  )
  .input(z.object({ id, reason: z.string().trim().max(500).optional() }))
  .output(
    z.object({
      ok,
      refunds: z.array(z.object({ id: z.string(), state: z.string() })),
      /** Payments whose refund could not be started: refund them manually. */
      failedRefunds: z.array(z.object({ paymentId: z.string(), error: z.string() })),
      /** Uncaptured amounts still held on the card: cancel again to retry, or release at the provider. */
      failedReleases: z.array(z.object({ paymentId: z.string(), error: z.string() })),
    }),
  )

const noteId = z.number().int().positive()
const noteBody = z.string().trim().min(1).max(5000)

export const orderNoteSchema = z.object({
  id: noteId,
  body: z.string(),
  /** `customer` notes are written by the buyer at checkout; `internal` by an admin. */
  visibility: z.enum(["internal", "customer"]),
  pinned: z.boolean(),
  authorId: z.number().int(),
  authorName: z.string(),
  createdAt: z.number().int(),
  editedAt: z.number().int().nullable(),
  /** Author + 15-minute window, resolved per request so the panel only offers a valid edit. */
  editable: z.boolean(),
})

export const adminOrdersNotesList = adminProcedure("orders:read")
  .meta(agentTool({ risk: "read", summary: "List an order's internal notes, pinned first." }))
  .input(z.object({ orderId: id }))
  .output(z.object({ items: z.array(orderNoteSchema) }))

export const adminOrdersNotesAdd = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Add an internal note to an order." }))
  .input(z.object({ orderId: id, body: noteBody }))
  .output(z.object({ note: orderNoteSchema }))

export const adminOrdersNotesEdit = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Edit an internal note (author only, within 15 minutes).",
    }),
  )
  .input(z.object({ orderId: id, id: noteId, body: noteBody }))
  .output(z.object({ note: orderNoteSchema }))

export const adminOrdersNotesDelete = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Soft-delete an internal note." }))
  .input(z.object({ orderId: id, id: noteId }))
  .output(z.object({ ok }))

export const adminOrdersNotesPin = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Toggle whether an internal note is pinned." }))
  .input(z.object({ orderId: id, id: noteId }))
  .output(z.object({ note: orderNoteSchema }))

/** Outbox steps of one order (invoice, label, notification); never the payload body. */
export const adminOrdersSteps = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List an order's outbox steps (invoice, label, notification) without payloads.",
    }),
  )
  .input(z.object({ id }))
  .output(z.object({ items: z.array(orderStepSchema) }))

export const adminOrdersNotes = {
  list: adminOrdersNotesList,
  add: adminOrdersNotesAdd,
  edit: adminOrdersNotesEdit,
  delete: adminOrdersNotesDelete,
  pin: adminOrdersNotesPin,
}

export const adminOrders = {
  setShippingAddress: adminOrdersSetShippingAddress,
  list: adminOrdersList,
  get: adminOrdersGet,
  searchVariants: adminOrdersSearchVariants,
  create: adminOrdersCreate,
  createOptions: adminOrdersCreateOptions,
  transition: adminOrdersTransition,
  cancel: adminOrdersCancel,
  hold: adminOrdersHold,
  release: adminOrdersRelease,
  customerLink: adminOrdersCustomerLink,
  history: adminOrdersHistory,
  resendMessage: adminOrdersResendMessage,
  steps: adminOrdersSteps,
  amendPreview: adminOrdersAmendPreview,
  amend: adminOrdersAmend,
  notes: adminOrdersNotes,
  entitlements: { list: adminOrdersEntitlementsList },
  tags: adminOrdersTags,
}
