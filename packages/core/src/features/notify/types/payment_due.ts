// `payment_due` notification: an order that is paid later is due soon, or its due date has passed.
import { z } from "zod"
import { formatPrice } from "../../../lib/money"
import type { NotificationLang, NotificationTypeDefinition } from "./registry"

const paymentDueDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  total: z.string(),
  dueDate: z.string(),
  /** The due date has passed. */
  overdue: z.boolean().optional(),
  /** Order id, turned into `url` at send time (see `orderLink.ts`). */
  order: z.string().optional(),
  accountOrder: z.string().optional(),
  url: z.string().optional(),
})

export type PaymentDueData = z.infer<typeof paymentDueDataSchema>

const LOCALES = { en: "en-US", tr: "tr-TR" } as const

export function buildPaymentDueData(
  source: {
    number: string
    customerName: string
    totalGross: number
    currency: string
    dueAt: number
    timeZone: string
  },
  now: number,
  lang: NotificationLang,
): PaymentDueData {
  return {
    number: source.number,
    customerName: source.customerName,
    total: formatPrice(source.totalGross, source.currency, LOCALES[lang]),
    dueDate: new Intl.DateTimeFormat(LOCALES[lang], {
      dateStyle: "long",
      timeZone: source.timeZone,
    }).format(source.dueAt),
    ...(source.dueAt < now ? { overdue: true } : {}),
  }
}

const en = {
  subject: "{{#if overdue}}Overdue: {{/if}}payment for order {{ number }}",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "<p>{{#if overdue}}The payment for your order was due on {{ dueDate }} and has not reached us yet." +
    "{{else}}The payment for your order is due on {{ dueDate }}.{{/if}}</p>" +
    "<p>Order <strong>{{ number }}</strong><br>Amount: <strong>{{ total }}</strong></p>" +
    "<p>If you have paid in the meantime, there is nothing left to do.</p>" +
    '{{#if url}}<p><a href="{{ url }}">View your order</a></p>{{/if}}',
  text:
    "Hi {{ customerName }},\n\n" +
    "{{#if overdue}}The payment for your order was due on {{ dueDate }} and has not reached us yet." +
    "{{else}}The payment for your order is due on {{ dueDate }}.{{/if}}\n\n" +
    "Order {{ number }}\nAmount: {{ total }}\n\n" +
    "If you have paid in the meantime, there is nothing left to do.\n" +
    "{{#if url}}\nView your order: {{ url }}\n{{/if}}",
}

const tr = {
  subject: "{{#if overdue}}Vadesi geçti: {{/if}}{{ number }} numaralı siparişin ödemesi",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "<p>{{#if overdue}}Siparişinizin son ödeme günü {{ dueDate }} idi, ödeme henüz bize ulaşmadı." +
    "{{else}}Siparişinizin son ödeme günü {{ dueDate }}.{{/if}}</p>" +
    "<p>Sipariş <strong>{{ number }}</strong><br>Tutar: <strong>{{ total }}</strong></p>" +
    "<p>Bu arada ödediyseniz yapmanız gereken bir şey yok.</p>" +
    '{{#if url}}<p><a href="{{ url }}">Siparişinizi görüntüleyin</a></p>{{/if}}',
  text:
    "Merhaba {{ customerName }},\n\n" +
    "{{#if overdue}}Siparişinizin son ödeme günü {{ dueDate }} idi, ödeme henüz bize ulaşmadı." +
    "{{else}}Siparişinizin son ödeme günü {{ dueDate }}.{{/if}}\n\n" +
    "Sipariş {{ number }}\nTutar: {{ total }}\n\n" +
    "Bu arada ödediyseniz yapmanız gereken bir şey yok.\n" +
    "{{#if url}}\nSiparişinizi görüntüleyin: {{ url }}\n{{/if}}",
}

export const paymentDueType = {
  code: "payment_due",
  channels: ["email"] as const,
  dataSchema: paymentDueDataSchema,
  defaultTemplates: { en, tr },
  sample: {
    number: "ORD-1001",
    customerName: "Ada Lovelace",
    total: "$120.00",
    dueDate: "March 1, 2027",
  } satisfies PaymentDueData,
} satisfies NotificationTypeDefinition
