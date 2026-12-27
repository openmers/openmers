// `fulfillment.delivered` consumer (15-bildirimler §6, 10-kargo §6): a shipment reached the customer.
// Only a physical shipment that was sent is a delivery notice, not one the customer collected; a missing recipient or record succeeds silently.
import { fulfillmentLines, fulfillments, orderLines } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { personalizationLabelsSql } from "../../../lib/personalization"
import { orderPickup } from "../../orders/queries/orderPickup"
import { buildOrderDeliveredData } from "../types"
import { readableLines } from "./readableLines"
import { buildNotifyStatements, customerName, loadOrderRecipient, orderLinkData } from "./shared"

export const orderDeliveredHandler: JobHandler = async (job, ctx) => {
  const orderPublicId = job.payload.order
  const fulfillmentPublicId = job.payload.fulfillment
  if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
  if (typeof fulfillmentPublicId !== "string" || fulfillmentPublicId.length === 0) return
  const p = ctx.platform

  const loaded = await loadOrderRecipient(p, orderPublicId)
  if (!loaded) return
  const { order, customer, email } = loaded

  const [fulfillment] = await p.db
    .select({ id: fulfillments.id, kind: fulfillments.kind })
    .from(fulfillments)
    .where(and(eq(fulfillments.publicId, fulfillmentPublicId), eq(fulfillments.orderId, order.id)))
    .limit(1)
  if (fulfillment?.kind !== "physical" || (await orderPickup(p, order.id))) return

  const lines = await p.db
    .select({
      name: orderLines.name,
      quantity: fulfillmentLines.quantity,
      personalization: orderLines.personalization,
      personalizationLabels: personalizationLabelsSql(orderLines.variantId),
    })
    .from(fulfillmentLines)
    .innerJoin(orderLines, eq(orderLines.id, fulfillmentLines.orderLineId))
    .where(eq(fulfillmentLines.fulfillmentId, fulfillment.id))
  if (lines.length === 0) return

  const data = {
    ...buildOrderDeliveredData({
      number: order.number,
      customerName: customerName(customer),
      lines: await readableLines(p, order, lines),
    }),
    ...orderLinkData(customer, orderPublicId),
  }

  const statements = await buildNotifyStatements(p, {
    now: ctx.now,
    sourcePublicId: job.publicId,
    type: "order_delivered",
    salesChannelId: order.channelId,
    lang: order.lang,
    recipient: email,
    about: { order: orderPublicId, fulfillment: fulfillmentPublicId },
    data,
  })
  if (statements.length > 0) await p.atomic(statements)
}
