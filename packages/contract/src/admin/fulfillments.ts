import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Admin shipments (10-kargo §2, roadmap 20): channel-scoped like orders; every write audited.

const id = z.string().min(1).max(64)
const ok = z.literal(true)
// A blank value means "not given".
const optionalText = z
  .string()
  .trim()
  .max(120)
  .transform((v) => v || undefined)
  .optional()

// The page may hold the number of this parcel; the next parcels of the carrier reuse it.
const trackingUrl = z
  .union([z.literal(""), z.url({ protocol: /^https?$/ }).max(500)])
  .transform((v) => v || undefined)
  .optional()
  .describe(
    "The carrier's tracking page of this parcel; remembered for the carrier. Not needed for Yurtiçi, Aras, MNG (DHL eCommerce), PTT, Sürat, UPS, FedEx, DHL and USPS.",
  )

const fulfillmentView = z.object({
  id: z.string(),
  state: z.string(),
  kind: z.string(),
  carrier: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  trackingUrlTemplate: z.string().nullable(),
  deliveredAt: z.number().int().nullable(),
  createdAt: z.number().int(),
  lines: z.array(z.object({ orderLineId: z.string(), quantity: z.number().int() })),
})

export const adminFulfillmentsList = adminProcedure("orders:read")
  .meta(agentTool({ risk: "read", summary: "List an order's shipments." }))
  .input(z.object({ orderId: id }))
  .output(z.object({ items: z.array(fulfillmentView) }))

export const adminFulfillmentsCreate = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Create a shipment for order lines." }))
  .input(
    z.object({
      orderId: id,
      lines: z
        .array(z.object({ orderLineId: id, quantity: z.number().int().min(1) }))
        .min(1)
        .max(100),
      carrier: optionalText,
      trackingNumber: optionalText,
      trackingUrl,
    }),
  )
  .output(z.object({ id }))

export const adminFulfillmentsMarkShipped = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Mark a shipment as shipped." }))
  .input(
    z.object({
      id,
      carrier: optionalText,
      trackingNumber: optionalText,
      trackingUrl,
    }),
  )
  .output(z.object({ ok }))

const changedText = z.string().trim().max(120).optional()

export const adminFulfillmentsUpdateTracking = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Correct the carrier or tracking number of a shipment that has not arrived. What is left out stays, an empty text clears it. Sends no mail.",
    }),
  )
  .input(z.object({ id, carrier: changedText, trackingNumber: changedText, trackingUrl }))
  .output(z.object({ ok }))

export const adminFulfillmentsMarkDelivered = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Mark a shipment as delivered." }))
  .input(z.object({ id }))
  .output(z.object({ ok }))

const count = z.number().int().nonnegative()

export const adminFulfillmentsShipOrder = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Send everything left of one order: creates the shipment when needed and marks it shipped, which mails the customer. Call once per order.",
    }),
  )
  .input(z.object({ orderId: id, carrier: optionalText, trackingNumber: optionalText }))
  .output(z.object({ shipped: count }))

export const adminFulfillmentsDeliverOrder = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Mark every shipment of one order that is on its way as delivered.",
    }),
  )
  .input(z.object({ orderId: id }))
  .output(z.object({ delivered: count }))

/** Pending → cancelled restores the committed stock; later states cannot be cancelled. */
export const adminFulfillmentsCancel = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Cancel a pending shipment and restore stock." }))
  .input(z.object({ id }))
  .output(z.object({ ok }))

export const adminFulfillments = {
  list: adminFulfillmentsList,
  create: adminFulfillmentsCreate,
  markShipped: adminFulfillmentsMarkShipped,
  updateTracking: adminFulfillmentsUpdateTracking,
  markDelivered: adminFulfillmentsMarkDelivered,
  cancel: adminFulfillmentsCancel,
  shipOrder: adminFulfillmentsShipOrder,
  deliverOrder: adminFulfillmentsDeliverOrder,
}
