// `return_approved` notification (15-bildirimler §2, 10-kargo §3): the merchant accepted a return.
// Lists the returned lines and where to send them, plus the return shipping barcode and carrier once
// the record carries them; it is mailed again when those are filled in after the approval.
import { z } from "zod"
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

const en = {
  subject: "Your return for order {{ number }} is approved",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "<p>Your return for order <strong>{{ number }}</strong> is approved.</p>" +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}" +
    "{{#each personalization}}<br><small>{{ label }}: {{ value }}</small>{{/each}}</li>" +
    "{{/each}}</ul>" +
    "{{#if returnCode}}<p>Return code: {{ returnCode }}</p>{{/if}}" +
    "{{#if carrier}}<p>Carrier: {{ carrier }}</p>{{/if}}" +
    "{{#if returnTo}}<p>Send the items to:{{#each returnTo}}<br>{{ line }}{{/each}}</p>{{/if}}" +
    '{{#if url}}<p><a href="{{ url }}">View your order</a></p>{{/if}}',
  text:
    "Hi {{ customerName }},\n\n" +
    "Your return for order {{ number }} is approved.\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }}" +
    "{{#each personalization}}\n  {{ label }}: {{ value }}{{/each}}\n{{/each}}" +
    "{{#if returnCode}}Return code: {{ returnCode }}\n{{/if}}" +
    "{{#if carrier}}Carrier: {{ carrier }}\n{{/if}}" +
    "{{#if returnTo}}\nSend the items to:\n{{#each returnTo}}{{ line }}\n{{/each}}{{/if}}" +
    "{{#if url}}\nView your order: {{ url }}\n{{/if}}",
}

const tr = {
  subject: "{{ number }} numaralı sipariş iadeniz onaylandı",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "<p><strong>{{ number }}</strong> numaralı siparişiniz için iadeniz onaylandı.</p>" +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}" +
    "{{#each personalization}}<br><small>{{ label }}: {{ value }}</small>{{/each}}</li>" +
    "{{/each}}</ul>" +
    "{{#if returnCode}}<p>İade kodu: {{ returnCode }}</p>{{/if}}" +
    "{{#if carrier}}<p>Kargo firması: {{ carrier }}</p>{{/if}}" +
    "{{#if returnTo}}<p>Ürünleri şu adrese gönderin:{{#each returnTo}}<br>{{ line }}{{/each}}</p>{{/if}}" +
    '{{#if url}}<p><a href="{{ url }}">Siparişinizi görüntüleyin</a></p>{{/if}}',
  text:
    "Merhaba {{ customerName }},\n\n" +
    "{{ number }} numaralı siparişiniz için iadeniz onaylandı.\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }}" +
    "{{#each personalization}}\n  {{ label }}: {{ value }}{{/each}}\n{{/each}}" +
    "{{#if returnCode}}İade kodu: {{ returnCode }}\n{{/if}}" +
    "{{#if carrier}}Kargo firması: {{ carrier }}\n{{/if}}" +
    "{{#if returnTo}}\nÜrünleri şu adrese gönderin:\n{{#each returnTo}}{{ line }}\n{{/each}}{{/if}}" +
    "{{#if url}}\nSiparişinizi görüntüleyin: {{ url }}\n{{/if}}",
}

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
  defaultTemplates: { en, tr },
  sample: returnApprovedSample,
} satisfies NotificationTypeDefinition
