// `return_requested_admin` notification: a buyer asked for a return, and the merchant has to answer it.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const returnRequestedAdminDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  lines: z.array(z.object({ name: z.string(), quantity: z.number().int().nonnegative() })),
  reason: z.string().optional(),
  link: z.string(),
})

export type ReturnRequestedAdminData = z.infer<typeof returnRequestedAdminDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_return_requested_for_order({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_wants_to_return_items_of_order({ customerName: "{{ customerName }}", number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
    `{{#if reason}}<p>${m.mail_reason_2({ reason: "{{ reason }}" }, t)}</p>{{/if}}` +
    `<p><a href="{{ link }}">${m.mail_open_the_order({}, t)}</a></p>`,
  text:
    `${m.mail_wants_to_return_items_of_order({ customerName: "{{ customerName }}", number: "{{ number }}" }, t)}\n\n` +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "{{#if reason}}\n" +
    `${m.mail_reason_2({ reason: "{{ reason }}" }, t)}\n{{/if}}` +
    "\n" +
    `${m.mail_open_the_order_2({ link: "{{ link }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `returnRequestedAdminDataSchema`. */
export const returnRequestedAdminSample: ReturnRequestedAdminData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  lines: [{ name: "Sample item", quantity: 1 }],
  reason: "Too small",
  link: "https://example.com/admin/orders/ord_1001",
}

export const returnRequestedAdminType = {
  code: "return_requested_admin",
  channels: ["email"] as const,
  dataSchema: returnRequestedAdminDataSchema,
  defaultTemplates,
  sample: returnRequestedAdminSample,
} satisfies NotificationTypeDefinition
