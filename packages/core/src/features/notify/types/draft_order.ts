// `draft_order` notification: the shop prepared an order for the customer; the link opens its checkout.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const draftOrderDataSchema = z.object({
  customerName: z.string(),
  number: z.string(),
  message: z.string().optional(),
  lines: z.array(z.object({ name: z.string(), quantity: z.number().int().positive() })),
  total: z.string(),
  url: z.string(),
})

export type DraftOrderMailData = z.infer<typeof draftOrderDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_order_is_ready_to_pay({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    "{{#if message}}<p>{{ message }}</p>{{/if}}" +
    `<p>${m.mail_we_prepared_this_order_for_you({}, t)}</p>` +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
    `<p>${m.mail_total({ total: "{{ total }}" }, t)}</p>` +
    `<p><a href="{{ url }}">${m.mail_review_and_pay({}, t)}</a></p>`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    "{{#if message}}{{ message }}\n\n{{/if}}" +
    `${m.mail_we_prepared_this_order_for_you({}, t)}\n` +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "\n" +
    `${m.mail_total({ total: "{{ total }}" }, t)}\n` +
    `${m.mail_review_and_pay_2({ url: "{{ url }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `draftOrderDataSchema`. */
export const draftOrderSample: DraftOrderMailData = {
  customerName: "Ada Lovelace",
  number: "D-1",
  lines: [{ name: "Sample item", quantity: 1 }],
  total: "$20.00",
  url: "https://shop.example.com/checkout",
}

export const draftOrderType = {
  code: "draft_order",
  channels: ["email"] as const,
  dataSchema: draftOrderDataSchema,
  defaultTemplates,
  sample: draftOrderSample,
} satisfies NotificationTypeDefinition
