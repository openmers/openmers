// `payment_pending` notification (15-bildirimler §2, 06-odeme §9): an order placed with a manual
// payment method that has not been paid yet. The `order_placed` handler sends this type instead
// of `order_placed` for such an order, so the customer receives one e-mail, not two.
import { z } from "zod"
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

const en = {
  subject: "We received your order {{ number }}",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "<p>We received your order <strong>{{ number }}</strong>. The amount still to be paid is " +
    "<strong>{{ amount }}</strong>.</p>" +
    "{{#if instructions}}<p>{{ instructions }}</p>{{/if}}" +
    orderSummaryTemplates.en.html,
  text:
    "Hi {{ customerName }},\n\n" +
    "We received your order {{ number }}. The amount still to be paid is {{ amount }}.\n" +
    "{{#if instructions}}{{ instructions }}\n{{/if}}" +
    "\n" +
    orderSummaryTemplates.en.text,
}

const tr = {
  subject: "{{ number }} numaralı siparişinizi aldık",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "<p><strong>{{ number }}</strong> numaralı siparişinizi aldık. Ödenecek tutar " +
    "<strong>{{ amount }}</strong>.</p>" +
    "{{#if instructions}}<p>{{ instructions }}</p>{{/if}}" +
    orderSummaryTemplates.tr.html,
  text:
    "Merhaba {{ customerName }},\n\n" +
    "{{ number }} numaralı siparişinizi aldık. Ödenecek tutar {{ amount }}.\n" +
    "{{#if instructions}}{{ instructions }}\n{{/if}}" +
    "\n" +
    orderSummaryTemplates.tr.text,
}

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
  defaultTemplates: { en, tr },
  sample: paymentPendingSample,
} satisfies NotificationTypeDefinition
