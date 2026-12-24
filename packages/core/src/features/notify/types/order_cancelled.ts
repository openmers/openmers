// `order_cancelled` notification (15-bildirimler §2, 07-siparis §5): the order was cancelled before
// shipment. The text tells the customer whether money was taken, so a paid or refunded order gets a
// refund note while an unpaid one says nothing was charged. No line snapshot: the order never ships.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const orderCancelledDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  /** `true` when the order had a successful payment that a cancellation refunds. */
  refunded: z.boolean(),
})

export type OrderCancelledData = z.infer<typeof orderCancelledDataSchema>

export type OrderCancelledSource = {
  number: string
  customerName: string
  paymentStatus: string
}

/** Payment states where money was taken, so the customer expects a refund note. */
const CHARGED_PAYMENT_STATUSES = new Set(["paid", "partially_refunded", "refunded"])

export function buildOrderCancelledData(source: OrderCancelledSource): OrderCancelledData {
  return {
    number: source.number,
    customerName: source.customerName,
    refunded: CHARGED_PAYMENT_STATUSES.has(source.paymentStatus),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_order_has_been_cancelled({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_your_order_has_been_cancelled_2({ number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    `{{#if refunded}}<p>${m.mail_if_you_were_charged_a_refund_is_on({}, t)}</p>` +
    `{{else}}<p>${m.mail_you_were_not_charged_for_this_order({}, t)}</p>{{/if}}`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_your_order_has_been_cancelled_2({ number: "{{ number }}" }, t)}\n` +
    `{{#if refunded}}${m.mail_if_you_were_charged_a_refund_is_on({}, t)}{{else}}${m.mail_you_were_not_charged_for_this_order({}, t)}{{/if}}` +
    "\n",
}))

/** Data used by admin previews and test sends; satisfies `orderCancelledDataSchema`. */
export const orderCancelledSample: OrderCancelledData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  refunded: true,
}

export const orderCancelledType = {
  code: "order_cancelled",
  channels: ["email"] as const,
  dataSchema: orderCancelledDataSchema,
  defaultTemplates,
  sample: orderCancelledSample,
} satisfies NotificationTypeDefinition
