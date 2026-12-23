// `draft_order` notification: the shop prepared an order for the customer; the link opens its checkout.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

export const draftOrderDataSchema = z.object({
  customerName: z.string(),
  number: z.string(),
  message: z.string().optional(),
  lines: z.array(z.object({ name: z.string(), quantity: z.number().int().positive() })),
  total: z.string(),
  url: z.string(),
})

export type DraftOrderMailData = z.infer<typeof draftOrderDataSchema>

const en = {
  subject: "Your order {{ number }} is ready to pay",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "{{#if message}}<p>{{ message }}</p>{{/if}}" +
    "<p>We prepared this order for you:</p>" +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
    "<p>Total: {{ total }}</p>" +
    '<p><a href="{{ url }}">Review and pay</a></p>',
  text:
    "Hi {{ customerName }},\n\n" +
    "{{#if message}}{{ message }}\n\n{{/if}}" +
    "We prepared this order for you:\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "\nTotal: {{ total }}\nReview and pay: {{ url }}\n",
}

const tr = {
  subject: "{{ number }} numaralı siparişiniz ödemeye hazır",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "{{#if message}}<p>{{ message }}</p>{{/if}}" +
    "<p>Bu siparişi sizin için hazırladık:</p>" +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
    "<p>Toplam: {{ total }}</p>" +
    '<p><a href="{{ url }}">Siparişi görün ve ödeyin</a></p>',
  text:
    "Merhaba {{ customerName }},\n\n" +
    "{{#if message}}{{ message }}\n\n{{/if}}" +
    "Bu siparişi sizin için hazırladık:\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "\nToplam: {{ total }}\nSiparişi görün ve ödeyin: {{ url }}\n",
}

/** Data used by admin previews and test sends; satisfies `draftOrderDataSchema`. */
export const draftOrderSample: DraftOrderMailData = {
  customerName: "Ada Lovelace",
  number: "D-1",
  lines: [{ name: "Sample item", quantity: 1 }],
  total: "$20.00",
  url: "https://shop.example.com/checkout",
}

export const draftOrderType = {
  code: "draft_order",
  channels: ["email"] as const,
  dataSchema: draftOrderDataSchema,
  defaultTemplates: { en, tr },
  sample: draftOrderSample,
} satisfies NotificationTypeDefinition
