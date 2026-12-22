// `return_requested_admin` notification: a buyer asked for a return, and the merchant has to answer it.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

export const returnRequestedAdminDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  lines: z.array(z.object({ name: z.string(), quantity: z.number().int().nonnegative() })),
  reason: z.string().optional(),
  link: z.string(),
})

export type ReturnRequestedAdminData = z.infer<typeof returnRequestedAdminDataSchema>

const en = {
  subject: "Return requested for order {{ number }}",
  html:
    "<p>{{ customerName }} wants to return items of order <strong>{{ number }}</strong>.</p>" +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
    "{{#if reason}}<p>Reason: {{ reason }}</p>{{/if}}" +
    '<p><a href="{{ link }}">Open the order</a></p>',
  text:
    "{{ customerName }} wants to return items of order {{ number }}.\n\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "{{#if reason}}\nReason: {{ reason }}\n{{/if}}" +
    "\nOpen the order: {{ link }}\n",
}

const tr = {
  subject: "{{ number }} numaralı sipariş için iade talebi",
  html:
    "<p>{{ customerName }}, <strong>{{ number }}</strong> numaralı siparişten ürün iade etmek istiyor.</p>" +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
    "{{#if reason}}<p>Neden: {{ reason }}</p>{{/if}}" +
    '<p><a href="{{ link }}">Siparişi açın</a></p>',
  text:
    "{{ customerName }}, {{ number }} numaralı siparişten ürün iade etmek istiyor.\n\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}" +
    "{{#if reason}}\nNeden: {{ reason }}\n{{/if}}" +
    "\nSiparişi açın: {{ link }}\n",
}

/** Data used by admin previews and test sends; satisfies `returnRequestedAdminDataSchema`. */
export const returnRequestedAdminSample: ReturnRequestedAdminData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  lines: [{ name: "Sample item", quantity: 1 }],
  reason: "Too small",
  link: "https://example.com/admin/orders/ord_1001",
}

export const returnRequestedAdminType = {
  code: "return_requested_admin",
  channels: ["email"] as const,
  dataSchema: returnRequestedAdminDataSchema,
  defaultTemplates: { en, tr },
  sample: returnRequestedAdminSample,
} satisfies NotificationTypeDefinition
