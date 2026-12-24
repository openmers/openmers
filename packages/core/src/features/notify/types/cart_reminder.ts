// `cart_reminder` notification (15-bildirimler §2): one reminder for a signed-in customer's idle
// cart. Item names are escaped by the template engine; the link is present only when the channel
// has a primary domain.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const cartReminderDataSchema = z.object({
  customerName: z.string(),
  lines: z.array(z.object({ name: z.string(), quantity: z.number().int().positive() })),
  url: z.string().optional(),
})

export type CartReminderData = z.infer<typeof cartReminderDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_you_left_something_in_your_cart({}, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_these_items_are_still_waiting_in_your_cart({}, t)}</p>` +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_your_cart({}, t)}</a></p>{{/if}}`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_these_items_are_still_waiting_in_your_cart({}, t)}\n` +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "{{#if url}}\n" +
    `${m.mail_view_your_cart_2({ url: "{{ url }}" }, t)}\n{{/if}}`,
}))

/** Data used by admin previews and test sends; satisfies `cartReminderDataSchema`. */
export const cartReminderSample: CartReminderData = {
  customerName: "Ada Lovelace",
  lines: [{ name: "Sample item", quantity: 1 }],
  url: "https://shop.example.com/cart",
}

export const cartReminderType = {
  code: "cart_reminder",
  channels: ["email"] as const,
  dataSchema: cartReminderDataSchema,
  defaultTemplates,
  sample: cartReminderSample,
  marketing: true,
} satisfies NotificationTypeDefinition
