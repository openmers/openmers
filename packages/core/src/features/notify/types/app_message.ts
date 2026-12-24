// `app_message` notification: one of the shop's own small apps writes to a buyer about their order or booking.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

const dataSchema = z.object({
  /** The app that wrote it, for its daily limit. */
  app: z.string().optional(),
  customerName: z.string(),
  subject: z.string(),
  paragraphs: z.array(z.object({ text: z.string() })),
  /** Order id, turned into `url` at send time (see `orderLink.ts`). */
  order: z.string().optional(),
  accountOrder: z.string().optional(),
  url: z.string().optional(),
})

const defaultTemplates = inEveryLanguage((t) => ({
  subject: "{{ subject }}",
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>{{#each paragraphs}}<p>{{ text }}</p>{{/each}}` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_your_order({}, t)}</a></p>{{/if}}`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n{{#each paragraphs}}{{ text }}\n\n{{/each}}` +
    `{{#if url}}${m.mail_view_your_order_2({ url: "{{ url }}" }, t)}\n{{/if}}`,
}))

export const appMessageType = {
  code: "app_message",
  channels: ["email"] as const,
  dataSchema,
  defaultTemplates,
  sample: {
    customerName: "Ada Lovelace",
    subject: "Your licence",
    paragraphs: [{ text: "Your licence number is LIC-1001." }, { text: "Keep this e-mail." }],
  },
} satisfies NotificationTypeDefinition
