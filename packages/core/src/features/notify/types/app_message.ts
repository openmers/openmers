// `app_message` notification: one of the shop's own small apps writes to a buyer about their order or booking.
import { z } from "zod"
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

const set = (hello: string, view: string) => ({
  subject: "{{ subject }}",
  html:
    `<p>${hello} {{ customerName }},</p>{{#each paragraphs}}<p>{{ text }}</p>{{/each}}` +
    `{{#if url}}<p><a href="{{ url }}">${view}</a></p>{{/if}}`,
  text:
    `${hello} {{ customerName }},\n\n{{#each paragraphs}}{{ text }}\n\n{{/each}}` +
    `{{#if url}}${view}: {{ url }}\n{{/if}}`,
})

export const appMessageType = {
  code: "app_message",
  channels: ["email"] as const,
  dataSchema,
  defaultTemplates: {
    en: set("Hi", "View your order"),
    tr: set("Merhaba", "Siparişinizi görüntüleyin"),
  },
  sample: {
    customerName: "Ada Lovelace",
    subject: "Your licence",
    paragraphs: [{ text: "Your licence number is LIC-1001." }, { text: "Keep this e-mail." }],
  },
} satisfies NotificationTypeDefinition
