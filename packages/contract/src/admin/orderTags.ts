import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { orderSummarySchema, orderViewSchema } from "../shop/orders"

// Admin order tags (07-siparis): orders:write, channel-scoped, every write audited.

const id = z.string().min(1).max(64)
const ok = z.literal(true)
const tagValue = z.string().trim().min(1).max(64)

/** Admin order reads add the order's tags; the shop schemas leave them out. */
export const adminOrderSummarySchema = orderSummarySchema.extend({
  tags: z.array(z.string()),
  /** Name on the parcel, else on the customer record. */
  buyer: z.string().nullable().optional(),
  /** No shipment can be made for now. */
  onHold: z.boolean().optional(),
  /** Set for an order that is paid later; epoch ms. */
  paymentDueAt: z.number().int().nullish(),
})
export const adminOrderViewSchema = orderViewSchema.extend({
  lines: z.array(
    orderViewSchema.shape.lines.element.extend({
      /** Physical units not on a shipment yet. */
      shippableQuantity: z.number().int(),
      /** Units per warehouse, when no single one covered the line; else empty. */
      warehouses: z
        .array(z.object({ name: z.string(), sku: z.string(), units: z.number().int() }))
        .optional(),
    }),
  ),
  tags: z.array(z.string()),
  /** Set while no shipment can be made. */
  hold: z.object({ reason: z.string(), at: z.number().int() }).nullable(),
  /** Company the order belongs to; `null` for personal and ambiguous-membership orders. */
  company: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** Snapshotted company payment terms in days; `null` when not set or no company. */
  paymentTermsDays: z.number().int().nullable(),
  /** Set for an order that is paid later; epoch ms. */
  paymentDueAt: z.number().int().nullish(),
  /** Who the order goes to; `email` is `null` without `customers:read_pii`. */
  buyer: z
    .object({
      customerId: z.string(),
      name: z.string().nullable(),
      email: z.string().nullable(),
      shippingAddress: z.record(z.string(), z.unknown()).nullable(),
      /** `null` when the order has none or it equals the shipping address. */
      billingAddress: z.record(z.string(), z.unknown()).nullable(),
      shippingMethod: z.string().nullable(),
      /** Checkout fields of the shop's own apps; empty without `customers:read_pii`. */
      checkoutFields: z.array(
        z.object({
          app: z.string(),
          key: z.string(),
          label: z.string(),
          value: z.string(),
          /** What people read instead of `value`: the name of a choice, a tick for a box. */
          text: z.string().optional(),
        }),
      ),
    })
    .nullable(),
  /** Promotions and coupons behind `discountTotal`; `name` is `null` for a discount given by hand. */
  discounts: z.array(
    z.object({
      name: z.string().nullable(),
      couponCode: z.string().nullable(),
      amount: z.number().int(),
    }),
  ),
  /** Whether `admin.orders.transition` to `completed` would pass its guards right now. */
  canComplete: z.boolean(),
  /** Readable refusal when `canComplete` is false; `null` otherwise. */
  completeBlockedReason: z.string().nullable(),
  /** Unpaid rest `admin.payments.markPaid` would record; `null` when it does not apply. */
  payableByHand: z.number().int().nullable(),
  /** Store credit the order spent and how much of it went back; `null` when it spent none. */
  storeCredit: z.object({ used: z.number().int(), returned: z.number().int() }).nullable(),
  /** Refunds the customer did not get: refused by the provider, or not yet confirmed (`unknown`). */
  failedRefunds: z.array(
    z.object({
      id: z.string(),
      amount: z.number().int(),
      state: z.enum(["failed", "unknown"]),
      createdAt: z.number().int(),
    }),
  ),
})

export const adminOrdersTagsAdd = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Add a tag to an order (trimmed, lowercase, idempotent).",
    }),
  )
  .input(z.object({ orderId: id, tag: tagValue }))
  .output(z.object({ ok, added: z.boolean() }))

export const adminOrdersTagsRemove = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Remove a tag from an order (idempotent)." }))
  .input(z.object({ orderId: id, tag: tagValue }))
  .output(z.object({ ok, removed: z.boolean() }))

const tagCount = z.number().int().nonnegative()

export const adminOrdersTagsBulk = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Add or remove one tag on up to 100 orders (idempotent); returns changed/unchanged/missing/skipped counts.",
    }),
  )
  .input(
    z.object({
      tag: tagValue,
      action: z.enum(["add", "remove"]),
      orderIds: z.array(id).min(1).max(100),
    }),
  )
  .output(
    z.object({ changed: tagCount, unchanged: tagCount, missing: tagCount, skipped: tagCount }),
  )

export const adminOrdersTags = {
  add: adminOrdersTagsAdd,
  remove: adminOrdersTagsRemove,
  bulk: adminOrdersTagsBulk,
}
