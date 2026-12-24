// `return_approved` notification (15-bildirimler §2, 10-kargo §3): the merchant accepted a return.
// Lists the returned lines and where to send them, plus the return shipping barcode and carrier once
// the record carries them; it is mailed again when those are filled in after the approval.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import { personalizationRows } from "./personalization"
import type { NotificationTypeDefinition } from "./registry"

export const returnApprovedDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  lines: z.array(
    z.object({
      name: z.string(),
      quantity: z.number().int().nonnegative(),
      personalization: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    }),
  ),
  returnCode: z.string().optional(),
  carrier: z.string().optional(),
  /** Lines of the store address the goods go back to. */
  returnTo: z.array(z.object({ line: z.string() })).optional(),
  /** Order id, turned into `url` at send time (see `orderLink.ts`). */
  order: z.string().optional(),
  accountOrder: z.string().optional(),
  url: z.string().optional(),
})

export type ReturnApprovedData = z.infer<typeof returnApprovedDataSchema>

export type ReturnApprovedSource = {
  number: string
  customerName: string
  lines: readonly {
    name: string
    quantity: number
    personalization?: Record<string, unknown> | null
  }[]
  returnCode?: string | null
  carrier?: string | null
  storeAddress?: string
}

function clean(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : undefined
}

export function buildReturnApprovedData(source: ReturnApprovedSource): ReturnApprovedData {
  const returnCode = clean(source.returnCode)
  const carrier = clean(source.carrier)
  const returnTo = (source.storeAddress ?? "")
    .split(/\r?\n/)
    .map((line) => ({ line: line.trim() }))
    .filter(({ line }) => line.length > 0)
  return {
    number: source.number,
    customerName: source.customerName,
    lines: source.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      personalization: personalizationRows(line.personalization),
    })),
    ...(returnCode ? { returnCode } : {}),
    ...(carrier ? { carrier } : {}),
    ...(returnTo.length > 0 ? { returnTo } : {}),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_return_for_order_is_approved({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_your_return_for_order_is_approved_2({ number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}{{#each personalization}}<br>" +
    "<small>{{ label }}: {{ value }}</small>{{/each}}</li>{{/each}}</ul>" +
    `{{#if returnCode}}<p>${m.mail_return_code({ returnCode: "{{ returnCode }}" }, t)}</p>{{/if}}` +
    `{{#if carrier}}<p>${m.mail_carrier({ carrier: "{{ carrier }}" }, t)}</p>{{/if}}` +
    `{{#if returnTo}}<p>${m.mail_send_the_items_to({}, t)}{{#each returnTo}}<br>` +
    "{{ line }}{{/each}}" +
    "</p>{{/if}}" +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_your_order({}, t)}</a></p>{{/if}}`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_your_return_for_order_is_approved_2({ number: "{{ number }}" }, t)}\n` +
    "{{#each lines}}- {{ name }} x {{ quantity }}{{#each personalization}}\n" +
    "  {{ label }}: {{ value }}{{/each}}" +
    "\n{{/each}}" +
    `{{#if returnCode}}${m.mail_return_code({ returnCode: "{{ returnCode }}" }, t)}\n{{/if}}` +
    `{{#if carrier}}${m.mail_carrier({ carrier: "{{ carrier }}" }, t)}\n{{/if}}` +
    "{{#if returnTo}}\n" +
    `${m.mail_send_the_items_to({}, t)}\n` +
    "{{#each returnTo}}{{ line }}\n{{/each}}{{/if}}" +
    "{{#if url}}\n" +
    `${m.mail_view_your_order_2({ url: "{{ url }}" }, t)}\n{{/if}}`,
}))

/** Data used by admin previews and test sends; satisfies `returnApprovedDataSchema`. */
export const returnApprovedSample: ReturnApprovedData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  lines: [{ name: "Sample item", quantity: 1, personalization: [] }],
  returnCode: "RMA-1001",
  carrier: "Sample Carrier",
  returnTo: [{ line: "1 Sample Street" }, { line: "Sample City" }],
}

export const returnApprovedType = {
  code: "return_approved",
  channels: ["email"] as const,
  dataSchema: returnApprovedDataSchema,
  defaultTemplates,
  sample: returnApprovedSample,
} satisfies NotificationTypeDefinition
