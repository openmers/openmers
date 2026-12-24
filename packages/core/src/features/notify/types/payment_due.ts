// `payment_due` notification: an order that is paid later is due soon, or its due date has passed.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { formatPrice } from "../../../lib/money"
import { m } from "../../../paraglide/messages.js"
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
    total: formatPrice(source.totalGross, source.currency, lang),
    dueDate: new Intl.DateTimeFormat(lang, {
      dateStyle: "long",
      timeZone: source.timeZone,
    }).format(source.dueAt),
    ...(source.dueAt < now ? { overdue: true } : {}),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject:
    `{{#if overdue}}${m.mail_overdue({}, t)} {{/if}}` +
    m.mail_payment_for_order({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>{{#if overdue}}${m.mail_the_payment_for_your_order_was_due_on({ dueDate: "{{ dueDate }}" }, t)}{{else}}${m.mail_the_payment_for_your_order_is_due_on({ dueDate: "{{ dueDate }}" }, t)}{{/if}}` +
    "</p>" +
    `<p>${m.mail_order({ number: "<strong>{{ number }}</strong>" }, t)}<br>` +
    `${m.mail_amount({ total: "<strong>{{ total }}</strong>" }, t)}</p>` +
    `<p>${m.mail_if_you_have_paid_in_the_meantime_there({}, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_your_order({}, t)}</a></p>{{/if}}`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `{{#if overdue}}${m.mail_the_payment_for_your_order_was_due_on({ dueDate: "{{ dueDate }}" }, t)}{{else}}${m.mail_the_payment_for_your_order_is_due_on({ dueDate: "{{ dueDate }}" }, t)}{{/if}}` +
    "\n\n" +
    `${m.mail_order({ number: "{{ number }}" }, t)}\n` +
    `${m.mail_amount({ total: "{{ total }}" }, t)}\n\n` +
    `${m.mail_if_you_have_paid_in_the_meantime_there({}, t)}\n` +
    "{{#if url}}\n" +
    `${m.mail_view_your_order_2({ url: "{{ url }}" }, t)}\n{{/if}}`,
}))

export const paymentDueType = {
  code: "payment_due",
  channels: ["email"] as const,
  dataSchema: paymentDueDataSchema,
  defaultTemplates,
  sample: {
    number: "ORD-1001",
    customerName: "Ada Lovelace",
    total: "$120.00",
    dueDate: "March 1, 2027",
  } satisfies PaymentDueData,
} satisfies NotificationTypeDefinition
