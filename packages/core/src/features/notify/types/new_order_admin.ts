// `new_order_admin` notification (15-bildirimler §2, 02-ticaret §8): every active super admin is
// told about a new order. The order`order.placed` handler fans this out next to the customer e-mail;
// the deterministic rows keep a retried event from sending twice.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { formatPrice } from "../../../lib/money"
import { m } from "../../../paraglide/messages.js"
import type { NotificationLang, NotificationTypeDefinition } from "./registry"

export const newOrderAdminDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  currency: z.string(),
  total: z.string(),
  /** Absent when the order was placed without a checkout. */
  paymentMethod: z.string().optional(),
  // rows queued before the link existed still send
  link: z.string().default(""),
})

export type NewOrderAdminData = z.infer<typeof newOrderAdminDataSchema>

export type NewOrderAdminSource = {
  number: string
  customerName: string
  currency: string
  totalGross: number
  paymentMethod?: string | null
  link: string
}

export function buildNewOrderAdminData(
  source: NewOrderAdminSource,
  lang: NotificationLang,
): NewOrderAdminData {
  return {
    number: source.number,
    customerName: source.customerName,
    currency: source.currency,
    total: formatPrice(source.totalGross, source.currency, lang),
    ...(source.paymentMethod ? { paymentMethod: source.paymentMethod } : {}),
    link: source.link,
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_new_order({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_a_new_order_was_placed({ number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    `<p>${m.mail_customer({ customerName: "{{ customerName }}" }, t)}<br>` +
    `${m.mail_total({ total: "<strong>{{ total }}</strong>" }, t)}{{#if paymentMethod}}<br>` +
    `${m.mail_payment({ paymentMethod: "{{ paymentMethod }}" }, t)}{{/if}}` +
    "</p>" +
    `<p><a href="{{ link }}">${m.mail_open_the_order({}, t)}</a></p>`,
  text:
    `${m.mail_a_new_order_was_placed({ number: "{{ number }}" }, t)}\n\n` +
    `${m.mail_customer({ customerName: "{{ customerName }}" }, t)}\n` +
    `${m.mail_total({ total: "{{ total }}" }, t)}\n` +
    `{{#if paymentMethod}}${m.mail_payment({ paymentMethod: "{{ paymentMethod }}" }, t)}\n{{/if}}` +
    "\n" +
    `${m.mail_open_the_order_2({ link: "{{ link }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `newOrderAdminDataSchema`. */
export const newOrderAdminSample: NewOrderAdminData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  currency: "USD",
  total: "$45.00",
  paymentMethod: "Credit card",
  link: "https://example.com/admin/orders/ord_1001",
}

export const newOrderAdminType = {
  code: "new_order_admin",
  channels: ["email"] as const,
  dataSchema: newOrderAdminDataSchema,
  defaultTemplates,
  sample: newOrderAdminSample,
} satisfies NotificationTypeDefinition
