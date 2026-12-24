// `order_delivered` notification (15-bildirimler §2, 10-kargo §6): a physical shipment reached the
// customer. The snapshot lists the lines in that shipment; a missing recipient or a digital shipment
// emits nothing.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import { personalizationRows } from "./personalization"
import type { NotificationTypeDefinition } from "./registry"

export const orderDeliveredDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  lines: z.array(
    z.object({
      name: z.string(),
      quantity: z.number().int().nonnegative(),
      personalization: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    }),
  ),
  /** Order id, turned into `url` at send time (see `orderLink.ts`). */
  order: z.string().optional(),
  accountOrder: z.string().optional(),
  url: z.string().optional(),
})

export type OrderDeliveredData = z.infer<typeof orderDeliveredDataSchema>

export type OrderDeliveredSource = {
  number: string
  customerName: string
  lines: readonly {
    name: string
    quantity: number
    personalization?: Record<string, unknown> | null
  }[]
}

export function buildOrderDeliveredData(source: OrderDeliveredSource): OrderDeliveredData {
  return {
    number: source.number,
    customerName: source.customerName,
    lines: source.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      personalization: personalizationRows(line.personalization),
    })),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_order_has_been_delivered({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_your_order_has_been_delivered_2({ number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}{{#each personalization}}<br>" +
    "<small>{{ label }}: {{ value }}</small>{{/each}}</li>{{/each}}</ul>" +
    `<p>${m.mail_we_hope_you_enjoy_it({}, t)}</p>` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_your_order_or_request_a_return({}, t)}</a></p>{{/if}}`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_your_order_has_been_delivered_2({ number: "{{ number }}" }, t)}\n` +
    "{{#each lines}}- {{ name }} x {{ quantity }}{{#each personalization}}\n" +
    "  {{ label }}: {{ value }}{{/each}}" +
    "\n{{/each}}" +
    "{{#if url}}\n" +
    `${m.mail_view_your_order_or_request_a_return_2({ url: "{{ url }}" }, t)}\n{{/if}}`,
}))

/** Data used by admin previews and test sends; satisfies `orderDeliveredDataSchema`. */
export const orderDeliveredSample: OrderDeliveredData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  lines: [{ name: "Sample item", quantity: 1, personalization: [] }],
}

export const orderDeliveredType = {
  code: "order_delivered",
  channels: ["email"] as const,
  dataSchema: orderDeliveredDataSchema,
  defaultTemplates,
  sample: orderDeliveredSample,
} satisfies NotificationTypeDefinition
