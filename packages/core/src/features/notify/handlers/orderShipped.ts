// `fulfillment.shipped` consumer (15-bildirimler §6, 10-kargo §6): one shipment left the warehouse.
// Only a physical shipment is a customer shipping notice; a digital or since cancelled one succeeds
// silently, as does a missing recipient or record. An order the customer collects is "ready" instead.
import { fulfillmentLines, fulfillments, orderLines } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { personalizationLabelsSql } from "../../../lib/personalization"
import { trackingUrl } from "../../../lib/tracking"
import { orderPickup } from "../../orders/queries/orderPickup"
import { loadShopTexts, shopTextIn } from "../../settings"
import { buildOrderShippedData } from "../types"
import { readableLines } from "./readableLines"
import { buildNotifyStatements, customerName, loadOrderRecipient, orderLinkData } from "./shared"

export const orderShippedHandler: JobHandler = async (job, ctx) => {
  const orderPublicId = job.payload.order
  const fulfillmentPublicId = job.payload.fulfillment
  if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
  if (typeof fulfillmentPublicId !== "string" || fulfillmentPublicId.length === 0) return
  const p = ctx.platform

  const loaded = await loadOrderRecipient(p, orderPublicId)
  if (!loaded) return
  const { order, customer, email } = loaded

  const [fulfillment] = await p.db
    .select({
      id: fulfillments.id,
      kind: fulfillments.kind,
      state: fulfillments.state,
      carrier: fulfillments.carrier,
      trackingNumber: fulfillments.trackingNumber,
      trackingUrlTemplate: fulfillments.trackingUrlTemplate,
    })
    .from(fulfillments)
    .where(and(eq(fulfillments.publicId, fulfillmentPublicId), eq(fulfillments.orderId, order.id)))
    .limit(1)
  if (!fulfillment) return
  if (fulfillment.kind !== "physical" || fulfillment.state === "cancelled") return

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

  const pickup = await orderPickup(p, order.id)
  const texts = pickup ? await loadShopTexts(p.db, order.channelId) : {}
  const readable = await readableLines(p, order, lines)
  const shipped = () =>
    buildOrderShippedData({
      number: order.number,
      customerName: customerName(customer),
      lines: readable,
      carrier: fulfillment.carrier,
      trackingNumber: fulfillment.trackingNumber,
      trackingUrl: trackingUrl(fulfillment.trackingUrlTemplate, fulfillment.trackingNumber),
    })
  const ready = pickup && {
    number: order.number,
    customerName: customerName(customer),
    lines: lines.map(({ name, quantity }) => ({ name, quantity })),
    place: shopTextIn(texts, order.lang, pickup.name),
    ...(pickup.address ? { address: pickup.address } : {}),
    ...(pickup.note ? { note: shopTextIn(texts, order.lang, pickup.note) } : {}),
  }
  const data = { ...(ready ?? shipped()), ...orderLinkData(customer, orderPublicId) }

  const statements = await buildNotifyStatements(p, {
    now: ctx.now,
    sourcePublicId: job.publicId,
    type: ready ? "order_ready" : "order_shipped",
    salesChannelId: order.channelId,
    lang: order.lang,
    recipient: email,
    about: { order: orderPublicId, fulfillment: fulfillmentPublicId },
    data,
  })
  if (statements.length > 0) await p.atomic(statements)
}
