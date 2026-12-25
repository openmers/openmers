// `warehouse_order` and `warehouse_order_cancelled`: whoever packs at a stock location learns what to
// send and where, or that an order they were told about is not to be sent after all.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const warehouseOrderDataSchema = z.object({
  number: z.string(),
  location: z.string(),
  shippingMethod: z.string().optional(),
  phone: z.string().optional(),
  address: z.array(z.object({ line: z.string() })).optional(),
  lines: z.array(
    z.object({
      name: z.string(),
      sku: z.string(),
      quantity: z.number().int(),
      shelf: z.string().optional(),
      personalization: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
    }),
  ),
})

export type WarehouseOrderData = z.infer<typeof warehouseOrderDataSchema>

const lines = {
  html:
    "<ul>{{#each lines}}<li>{{ quantity }} &times; {{ name }}{{#if sku}} ({{ sku }}){{/if}}" +
    "{{#if shelf}} · {{ shelf }}{{/if}}{{#each personalization}}<br>" +
    "<small>{{ label }}: {{ value }}</small>{{/each}}</li>{{/each}}</ul>",
  text:
    "{{#each lines}}- {{ quantity }} x {{ name }}{{#if sku}} ({{ sku }}){{/if}}" +
    "{{#if shelf}} - {{ shelf }}{{/if}}{{#each personalization}}\n  {{ label }}: {{ value }}{{/each}}\n{{/each}}",
}

const orderTemplates = inEveryLanguage((t) => ({
  subject: m.mail_warehouse_order({ number: "{{ number }}", location: "{{ location }}" }, t),
  html:
    `<p>${m.mail_warehouse_order_intro({ number: "<strong>{{ number }}</strong>", location: "{{ location }}" }, t)}</p>` +
    `${lines.html}{{#if shippingMethod}}<p>${m.mail_warehouse_shipping({ method: "{{ shippingMethod }}" }, t)}</p>{{/if}}` +
    `{{#if address}}<p>${m.mail_delivery_address({}, t)}{{#each address}}<br>{{ line }}{{/each}}` +
    "{{#if phone}}<br>{{ phone }}{{/if}}</p>{{/if}}" +
    `<p>${m.mail_warehouse_reply({}, t)}</p>`,
  text:
    `${m.mail_warehouse_order_intro({ number: "{{ number }}", location: "{{ location }}" }, t)}\n\n` +
    `${lines.text}{{#if shippingMethod}}\n${m.mail_warehouse_shipping({ method: "{{ shippingMethod }}" }, t)}\n{{/if}}` +
    `{{#if address}}\n${m.mail_delivery_address({}, t)}\n{{#each address}}{{ line }}\n{{/each}}` +
    `{{#if phone}}{{ phone }}\n{{/if}}{{/if}}\n${m.mail_warehouse_reply({}, t)}\n`,
}))

const cancelledTemplates = inEveryLanguage((t) => ({
  subject: m.mail_warehouse_cancelled({ number: "{{ number }}" }, t),
  html:
    `<p><strong>${m.mail_warehouse_cancelled({ number: "{{ number }}" }, t)}</strong></p>` +
    `<p>${m.mail_warehouse_cancelled_intro({ location: "{{ location }}" }, t)}</p>${lines.html}`,
  text:
    `${m.mail_warehouse_cancelled({ number: "{{ number }}" }, t)}\n\n` +
    `${m.mail_warehouse_cancelled_intro({ location: "{{ location }}" }, t)}\n\n${lines.text}`,
}))

/** Data used by admin previews and test sends; satisfies `warehouseOrderDataSchema`. */
export const warehouseOrderSample: WarehouseOrderData = {
  number: "ORD-1001",
  location: "Main warehouse",
  shippingMethod: "Standard delivery",
  phone: "+49 30 1234567",
  address: [{ line: "Ada Lovelace" }, { line: "1 Sample Street" }, { line: "10115 Berlin" }],
  lines: [{ name: "Coffee mug / White", sku: "MUG-W", quantity: 2, shelf: "A-04" }],
}

const base = {
  channels: ["email"] as const,
  dataSchema: warehouseOrderDataSchema,
  sample: warehouseOrderSample,
}

export const warehouseOrderType = {
  ...base,
  code: "warehouse_order",
  defaultTemplates: orderTemplates,
} satisfies NotificationTypeDefinition

export const warehouseOrderCancelledType = {
  ...base,
  code: "warehouse_order_cancelled",
  defaultTemplates: cancelledTemplates,
} satisfies NotificationTypeDefinition
