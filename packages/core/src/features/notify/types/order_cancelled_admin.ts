// `order_cancelled_admin` notification: a buyer cancelled an unpaid order that was not shipped yet.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const orderCancelledAdminDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  link: z.string(),
})

export type OrderCancelledAdminData = z.infer<typeof orderCancelledAdminDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_order_was_cancelled_by_the_customer({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_cancelled_order_do_not_ship_it_its_items({ customerName: "{{ customerName }}", number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    `<p><a href="{{ link }}">${m.mail_open_the_order({}, t)}</a></p>`,
  text:
    `${m.mail_cancelled_order_do_not_ship_it_its_items({ customerName: "{{ customerName }}", number: "{{ number }}" }, t)}\n\n` +
    `${m.mail_open_the_order_2({ link: "{{ link }}" }, t)}\n`,
}))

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
  defaultTemplates,
  sample: orderCancelledAdminSample,
} satisfies NotificationTypeDefinition
