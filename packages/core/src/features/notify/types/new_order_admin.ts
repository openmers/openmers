// `new_order_admin` notification (15-bildirimler §2, 02-ticaret §8): every active super admin is
// told about a new order. The order`order.placed` handler fans this out next to the customer e-mail;
// the deterministic rows keep a retried event from sending twice.
import { z } from "zod"
import { formatPrice } from "../../../lib/money"
import type { NotificationLang, NotificationTypeDefinition } from "./registry"

export const newOrderAdminDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  currency: z.string(),
  total: z.string(),
  // rows queued before the link existed still send
  link: z.string().default(""),
})

export type NewOrderAdminData = z.infer<typeof newOrderAdminDataSchema>

export type NewOrderAdminSource = {
  number: string
  customerName: string
  currency: string
  totalGross: number
  link: string
}

const LOCALES: Record<NotificationLang, string> = { en: "en-US", tr: "tr-TR" }

export function buildNewOrderAdminData(
  source: NewOrderAdminSource,
  lang: NotificationLang,
): NewOrderAdminData {
  return {
    number: source.number,
    customerName: source.customerName,
    currency: source.currency,
    total: formatPrice(source.totalGross, source.currency, LOCALES[lang]),
    link: source.link,
  }
}

const en = {
  subject: "New order {{ number }}",
  html:
    "<p>A new order <strong>{{ number }}</strong> was placed.</p>" +
    "<p>Customer: {{ customerName }}<br>Total: <strong>{{ total }}</strong></p>" +
    '<p><a href="{{ link }}">Open the order</a></p>',
  text:
    "A new order {{ number }} was placed.\n\n" +
    "Customer: {{ customerName }}\nTotal: {{ total }}\n\n" +
    "Open the order: {{ link }}\n",
}

const tr = {
  subject: "Yeni sipariş {{ number }}",
  html:
    "<p><strong>{{ number }}</strong> numaralı yeni bir sipariş alındı.</p>" +
    "<p>Müşteri: {{ customerName }}<br>Toplam: <strong>{{ total }}</strong></p>" +
    '<p><a href="{{ link }}">Siparişi açın</a></p>',
  text:
    "{{ number }} numaralı yeni bir sipariş alındı.\n\n" +
    "Müşteri: {{ customerName }}\nToplam: {{ total }}\n\n" +
    "Siparişi açın: {{ link }}\n",
}

/** Data used by admin previews and test sends; satisfies `newOrderAdminDataSchema`. */
export const newOrderAdminSample: NewOrderAdminData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  currency: "USD",
  total: "$45.00",
  link: "https://example.com/admin/orders/ord_1001",
}

export const newOrderAdminType = {
  code: "new_order_admin",
  channels: ["email"] as const,
  dataSchema: newOrderAdminDataSchema,
  defaultTemplates: { en, tr },
  sample: newOrderAdminSample,
} satisfies NotificationTypeDefinition
