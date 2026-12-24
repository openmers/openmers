// `order_link` notification: someone who lost the order mail asked for the link to the order's page.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

const orderLinkDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  /** Order id, turned into `url` at send time (see `orderLink.ts`). */
  order: z.string().optional(),
  accountOrder: z.string().optional(),
  url: z.string().optional(),
})

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_order({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_you_asked_for_the_page_of_your_order({ number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_your_order({}, t)}</a></p>{{/if}}` +
    `<p>${m.mail_if_it_was_not_you_you_can_ignore({}, t)}</p>`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_you_asked_for_the_page_of_your_order({ number: "{{ number }}" }, t)}\n` +
    "{{#if url}}\n" +
    `${m.mail_view_your_order_2({ url: "{{ url }}" }, t)}\n{{/if}}` +
    "\n" +
    `${m.mail_if_it_was_not_you_you_can_ignore({}, t)}\n`,
}))

export const orderLinkType = {
  code: "order_link",
  channels: ["email"] as const,
  dataSchema: orderLinkDataSchema,
  defaultTemplates,
  sample: {
    number: "ORD-1001",
    customerName: "Ada Lovelace",
    url: "https://shop.example.com/order",
  } satisfies z.infer<typeof orderLinkDataSchema>,
} satisfies NotificationTypeDefinition
