// `payment_pending` notification (15-bildirimler §2, 06-odeme §9): an order placed with a manual
// payment method that has not been paid yet. The `order_placed` handler sends this type instead
// of `order_placed` for such an order, so the customer receives one e-mail, not two.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import { buildOrderPlacedData, type OrderPlacedSource, orderPlacedDataSchema } from "./order_placed"
import { orderSummaryTemplates } from "./orderSummary"
import type { NotificationLang, NotificationTypeDefinition } from "./registry"

export const paymentPendingDataSchema = orderPlacedDataSchema
  // rows queued before the mail listed the order carry none of these
  .partial({ subtotal: true, shipping: true, total: true, lines: true })
  .extend({ amount: z.string(), instructions: z.string().optional() })

export type PaymentPendingData = z.infer<typeof paymentPendingDataSchema>

/** The confirmation's snapshot; the whole total is still due. */
export function buildPaymentPendingData(
  source: OrderPlacedSource,
  lang: NotificationLang,
): PaymentPendingData {
  const data = buildOrderPlacedData(source, lang)
  return { ...data, amount: data.total }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_we_received_your_order({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_we_received_your_order_the_amount_still_to({ number: "<strong>{{ number }}</strong>", amount: "<strong>{{ amount }}</strong>" }, t)}</p>` +
    "{{#if instructions}}<p>{{ instructions }}</p>{{/if}}" +
    orderSummaryTemplates[t.locale].html,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_we_received_your_order_the_amount_still_to({ number: "{{ number }}", amount: "{{ amount }}" }, t)}\n` +
    "{{#if instructions}}{{ instructions }}\n{{/if}}" +
    "\n" +
    orderSummaryTemplates[t.locale].text,
}))

/** Data used by admin previews and test sends; satisfies `paymentPendingDataSchema`. */
export const paymentPendingSample: PaymentPendingData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  currency: "USD",
  amount: "$45.00",
}

export const paymentPendingType = {
  code: "payment_pending",
  channels: ["email"] as const,
  dataSchema: paymentPendingDataSchema,
  defaultTemplates,
  sample: paymentPendingSample,
} satisfies NotificationTypeDefinition
