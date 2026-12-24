// `order_ready` notification: an order the customer collects is waiting for them. It goes out instead
// of `order_shipped`, with the place and the pickup note of the shipping method.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

const orderReadyDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  lines: z.array(z.object({ name: z.string(), quantity: z.number().int().nonnegative() })),
  place: z.string(),
  address: z.string().optional(),
  note: z.string().optional(),
  /** Order id, turned into `url` at send time (see `orderLink.ts`). */
  order: z.string().optional(),
  accountOrder: z.string().optional(),
  url: z.string().optional(),
})

const lines = "{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}"

const en = {
  subject: "Your order {{ number }} is ready for pickup",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "<p>Your order <strong>{{ number }}</strong> is ready. You can collect it here:</p>" +
    "<p><strong>{{ place }}</strong>{{#if address}}<br>{{ address }}{{/if}}</p>" +
    "{{#if note}}<p>{{ note }}</p>{{/if}}" +
    `<ul>${lines}</ul>` +
    '{{#if url}}<p><a href="{{ url }}">View your order</a></p>{{/if}}',
  text:
    "Hi {{ customerName }},\n\n" +
    "Your order {{ number }} is ready. You can collect it here:\n" +
    "{{ place }}\n{{#if address}}{{ address }}\n{{/if}}{{#if note}}{{ note }}\n{{/if}}\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "{{#if url}}\nView your order: {{ url }}\n{{/if}}",
}

const tr = {
  subject: "{{ number }} numaralı siparişiniz teslim almaya hazır",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "<p><strong>{{ number }}</strong> numaralı siparişiniz hazır. Buradan alabilirsiniz:</p>" +
    "<p><strong>{{ place }}</strong>{{#if address}}<br>{{ address }}{{/if}}</p>" +
    "{{#if note}}<p>{{ note }}</p>{{/if}}" +
    `<ul>${lines}</ul>` +
    '{{#if url}}<p><a href="{{ url }}">Siparişinizi görüntüleyin</a></p>{{/if}}',
  text:
    "Merhaba {{ customerName }},\n\n" +
    "{{ number }} numaralı siparişiniz hazır. Buradan alabilirsiniz:\n" +
    "{{ place }}\n{{#if address}}{{ address }}\n{{/if}}{{#if note}}{{ note }}\n{{/if}}\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "{{#if url}}\nSiparişinizi görüntüleyin: {{ url }}\n{{/if}}",
}

export const orderReadyType = {
  code: "order_ready",
  channels: ["email"] as const,
  dataSchema: orderReadyDataSchema,
  defaultTemplates: { en, tr },
  sample: {
    number: "ORD-1001",
    customerName: "Ada Lovelace",
    lines: [{ name: "Sample item", quantity: 1 }],
    place: "Main Street store",
    address: "1 Main Street, Springfield",
    note: "Open every day from 10 to 18. Bring your order number.",
  } satisfies z.infer<typeof orderReadyDataSchema>,
} satisfies NotificationTypeDefinition
