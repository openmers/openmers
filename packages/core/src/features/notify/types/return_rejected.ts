// `return_rejected` notification (15-bildirimler §2, 10-kargo §3): the merchant declined a return.
// The snapshot lists the returned lines; a rejection reason is shown only when one is supplied.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import { personalizationRows } from "./personalization"
import type { NotificationTypeDefinition } from "./registry"

export const returnRejectedDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  lines: z.array(
    z.object({
      name: z.string(),
      quantity: z.number().int().nonnegative(),
      personalization: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    }),
  ),
  rejectionReason: z.string().optional(),
})

export type ReturnRejectedData = z.infer<typeof returnRejectedDataSchema>

export type ReturnRejectedSource = {
  number: string
  customerName: string
  lines: readonly {
    name: string
    quantity: number
    personalization?: Record<string, unknown> | null
  }[]
  rejectionReason?: string | null
}

export function buildReturnRejectedData(source: ReturnRejectedSource): ReturnRejectedData {
  const rejectionReason = source.rejectionReason?.trim()
  return {
    number: source.number,
    customerName: source.customerName,
    lines: source.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      personalization: personalizationRows(line.personalization),
    })),
    ...(rejectionReason ? { rejectionReason } : {}),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_return_for_order_was_not_accepted({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_your_return_for_order_was_not_accepted_2({ number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}{{#each personalization}}<br>" +
    "<small>{{ label }}: {{ value }}</small>{{/each}}</li>{{/each}}</ul>" +
    `{{#if rejectionReason}}<p>${m.mail_reason({ rejectionReason: "{{ rejectionReason }}" }, t)}</p>{{/if}}`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_your_return_for_order_was_not_accepted_2({ number: "{{ number }}" }, t)}\n` +
    "{{#each lines}}- {{ name }} x {{ quantity }}{{#each personalization}}\n" +
    "  {{ label }}: {{ value }}{{/each}}" +
    "\n{{/each}}" +
    `{{#if rejectionReason}}${m.mail_reason({ rejectionReason: "{{ rejectionReason }}" }, t)}\n{{/if}}`,
}))

/** Data used by admin previews and test sends; satisfies `returnRejectedDataSchema`. */
export const returnRejectedSample: ReturnRejectedData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  lines: [{ name: "Sample item", quantity: 1, personalization: [] }],
  rejectionReason: "The item shows signs of use.",
}

export const returnRejectedType = {
  code: "return_rejected",
  channels: ["email"] as const,
  dataSchema: returnRejectedDataSchema,
  defaultTemplates,
  sample: returnRejectedSample,
} satisfies NotificationTypeDefinition
