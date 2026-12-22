// `order_cancelled_admin` notification: a buyer cancelled an unpaid order that was not shipped yet.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

export const orderCancelledAdminDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  link: z.string(),
})

export type OrderCancelledAdminData = z.infer<typeof orderCancelledAdminDataSchema>

const en = {
  subject: "Order {{ number }} was cancelled by the customer",
  html:
    "<p>{{ customerName }} cancelled order <strong>{{ number }}</strong>. Do not ship it; its items " +
    "are back in stock.</p>" +
    '<p><a href="{{ link }}">Open the order</a></p>',
  text:
    "{{ customerName }} cancelled order {{ number }}. Do not ship it; its items are back in stock.\n\n" +
    "Open the order: {{ link }}\n",
}

const tr = {
  subject: "Müşteri {{ number }} numaralı siparişi iptal etti",
  html:
    "<p>{{ customerName }}, <strong>{{ number }}</strong> numaralı siparişi iptal etti. Siparişi " +
    "göndermeyin; ürünler stoğa geri alındı.</p>" +
    '<p><a href="{{ link }}">Siparişi açın</a></p>',
  text:
    "{{ customerName }}, {{ number }} numaralı siparişi iptal etti. Siparişi göndermeyin; ürünler stoğa " +
    "geri alındı.\n\nSiparişi açın: {{ link }}\n",
}

/** Data used by admin previews and test sends; satisfies `orderCancelledAdminDataSchema`. */
export const orderCancelledAdminSample: OrderCancelledAdminData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  link: "https://example.com/admin/orders/ord_1001",
}

export const orderCancelledAdminType = {
  code: "order_cancelled_admin",
  channels: ["email"] as const,
  dataSchema: orderCancelledAdminDataSchema,
  defaultTemplates: { en, tr },
  sample: orderCancelledAdminSample,
} satisfies NotificationTypeDefinition
