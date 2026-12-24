// `order_shipped` notification (15-bildirimler §2, 10-kargo §6): the snapshot lists the lines in one
// shipment and the carrier/tracking details. A tracking URL becomes a link only when it parses as
// http(s); any other scheme is dropped so a template cannot inject a `javascript:` link.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import { personalizationRows } from "./personalization"
import type { NotificationTypeDefinition } from "./registry"

export const orderShippedDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  lines: z.array(
    z.object({
      name: z.string(),
      quantity: z.number().int().nonnegative(),
      personalization: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    }),
  ),
  carrier: z.string().optional(),
  trackingNumber: z.string().optional(),
  trackingUrl: z.string().optional(),
  /** Order id, turned into `url` at send time (see `orderLink.ts`). */
  order: z.string().optional(),
  accountOrder: z.string().optional(),
  url: z.string().optional(),
})

export type OrderShippedData = z.infer<typeof orderShippedDataSchema>

export type OrderShippedSource = {
  number: string
  customerName: string
  lines: readonly {
    name: string
    quantity: number
    personalization?: Record<string, unknown> | null
  }[]
  carrier?: string | null
  trackingNumber?: string | null
  trackingUrl?: string | null
}

function clean(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : undefined
}

/** Only an absolute `http:`/`https:` URL may reach the template's link block. */
function safeTrackingUrl(value: string | null | undefined): string | undefined {
  const raw = clean(value)
  if (!raw) return undefined
  try {
    const url = new URL(raw)
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined
  } catch {
    return undefined
  }
}

export function buildOrderShippedData(source: OrderShippedSource): OrderShippedData {
  const carrier = clean(source.carrier)
  const trackingNumber = clean(source.trackingNumber)
  const trackingUrl = safeTrackingUrl(source.trackingUrl)
  return {
    number: source.number,
    customerName: source.customerName,
    lines: source.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      personalization: personalizationRows(line.personalization),
    })),
    ...(carrier ? { carrier } : {}),
    ...(trackingNumber ? { trackingNumber } : {}),
    ...(trackingUrl ? { trackingUrl } : {}),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_order_has_shipped({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_your_order_is_on_its_way({ number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}{{#each personalization}}<br>" +
    "<small>{{ label }}: {{ value }}</small>{{/each}}</li>{{/each}}</ul>" +
    `{{#if carrier}}<p>${m.mail_carrier({ carrier: "{{ carrier }}" }, t)}</p>{{/if}}` +
    `{{#if trackingNumber}}<p>${m.mail_tracking_number({ trackingNumber: "{{ trackingNumber }}" }, t)}</p>{{/if}}` +
    `{{#if trackingUrl}}<p><a href="{{ trackingUrl }}">${m.mail_track_your_shipment({}, t)}</a></p>{{/if}}` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_your_order({}, t)}</a></p>{{/if}}`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_your_order_is_on_its_way({ number: "{{ number }}" }, t)}\n` +
    "{{#each lines}}- {{ name }} x {{ quantity }}{{#each personalization}}\n" +
    "  {{ label }}: {{ value }}{{/each}}" +
    "\n{{/each}}" +
    `{{#if carrier}}${m.mail_carrier({ carrier: "{{ carrier }}" }, t)}\n{{/if}}` +
    `{{#if trackingNumber}}${m.mail_tracking_number({ trackingNumber: "{{ trackingNumber }}" }, t)}\n{{/if}}` +
    `{{#if trackingUrl}}${m.mail_track_your_shipment_2({ trackingUrl: "{{ trackingUrl }}" }, t)}\n{{/if}}` +
    "{{#if url}}\n" +
    `${m.mail_view_your_order_2({ url: "{{ url }}" }, t)}\n{{/if}}`,
}))

/** Data used by admin previews and test sends; satisfies `orderShippedDataSchema`. */
export const orderShippedSample: OrderShippedData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  lines: [{ name: "Sample item", quantity: 1, personalization: [] }],
  carrier: "Sample Carrier",
  trackingNumber: "TRACK-1001",
  trackingUrl: "https://example.com/track/1001",
}

export const orderShippedType = {
  code: "order_shipped",
  channels: ["email"] as const,
  dataSchema: orderShippedDataSchema,
  defaultTemplates,
  sample: orderShippedSample,
} satisfies NotificationTypeDefinition
