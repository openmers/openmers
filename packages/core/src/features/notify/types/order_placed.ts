// `order_placed` notification (15-bildirimler §2): the snapshot is taken from the settled order, so a
// late e-mail still shows the amount that was actually charged. Money is formatted once, at snapshot
// time, because the template language has no formatting helpers.
import { z } from "zod"
import { formatPrice } from "../../../lib/money"
import { personalizationRows } from "./personalization"
import type { NotificationLang, NotificationTypeDefinition } from "./registry"

export const orderPlacedDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  currency: z.string(),
  subtotal: z.string(),
  shipping: z.string(),
  total: z.string(),
  /** Formatted order tax total; omitted in snapshots taken before the field was added. */
  tax: z.string().optional(),
  /** Formatted order discount total (including store credit when present). */
  discount: z.string().optional(),
  /** Formatted company payment terms, e.g. "Net 30 days"; omitted when the order has none. */
  paymentTerms: z.string().optional(),
  lines: z.array(
    z.object({
      name: z.string(),
      quantity: z.number().int().nonnegative(),
      total: z.string(),
      personalization: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    }),
  ),
  /** Guest order id; delivery signs it into `url`, never stored with the token. */
  order: z.string().optional(),
  url: z.string().optional(),
})

export type OrderPlacedData = z.infer<typeof orderPlacedDataSchema>

export type OrderPlacedSource = {
  number: string
  currency: string
  shippingTotal: number
  totalGross: number
  taxTotal?: number | null
  discountTotal?: number | null
  paymentTermsDays?: number | null
  customerName: string
  lines: readonly {
    name: string
    quantity: number
    unitPriceGross: number
    personalization?: Record<string, unknown> | null
  }[]
}

const LOCALES: Record<NotificationLang, string> = { en: "en-US", tr: "tr-TR" }

/** Formats every amount in the snapshot with the order currency and the notification language. */
export function buildOrderPlacedData(
  source: OrderPlacedSource,
  lang: NotificationLang,
): OrderPlacedData {
  const locale = LOCALES[lang]
  const money = (minor: number) => formatPrice(minor, source.currency, locale)
  const lineGross = source.lines.map((line) => line.unitPriceGross * line.quantity)
  return {
    number: source.number,
    customerName: source.customerName,
    currency: source.currency,
    // not the sum of the lines: unit prices are rounded, and the rows must add up to the total
    subtotal: money(source.totalGross - source.shippingTotal),
    shipping: money(source.shippingTotal),
    total: money(source.totalGross),
    ...(source.taxTotal ? { tax: money(source.taxTotal) } : {}),
    ...(source.discountTotal ? { discount: money(source.discountTotal) } : {}),
    ...(source.paymentTermsDays != null
      ? {
          paymentTerms:
            lang === "tr"
              ? `${source.paymentTermsDays} gün vade`
              : `Net ${source.paymentTermsDays} days`,
        }
      : {}),
    lines: source.lines.map((line, index) => ({
      name: line.name,
      quantity: line.quantity,
      total: money(lineGross[index] ?? 0),
      personalization: personalizationRows(line.personalization),
    })),
  }
}

const en = {
  subject: "Your order {{ number }} is confirmed",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "<p>Thanks for your order <strong>{{ number }}</strong>.</p>" +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }} — {{ total }}" +
    "{{#each personalization}}<br><small>{{ label }}: {{ value }}</small>{{/each}}</li>" +
    "{{/each}}</ul>" +
    "<p>Subtotal: {{ subtotal }}<br>" +
    "Shipping: {{ shipping }}<br>" +
    "<strong>Total: {{ total }}</strong>" +
    "{{#if tax}}<br>Includes tax: {{ tax }}{{/if}}" +
    "{{#if discount}}<br>Discount already applied: {{ discount }}{{/if}}</p>" +
    "{{#if paymentTerms}}<p>Payment terms: {{ paymentTerms }}</p>{{/if}}" +
    '{{#if url}}<p><a href="{{ url }}">View your order</a></p>{{/if}}',
  text:
    "Hi {{ customerName }},\n\n" +
    "Thanks for your order {{ number }}.\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }} - {{ total }}" +
    "{{#each personalization}}\n  {{ label }}: {{ value }}{{/each}}\n{{/each}}" +
    "\nSubtotal: {{ subtotal }}\n" +
    "Shipping: {{ shipping }}\nTotal: {{ total }}\n" +
    "{{#if tax}}Includes tax: {{ tax }}\n{{/if}}" +
    "{{#if discount}}Discount already applied: {{ discount }}\n{{/if}}" +
    "{{#if paymentTerms}}Payment terms: {{ paymentTerms }}\n{{/if}}" +
    "{{#if url}}\nView your order: {{ url }}\n{{/if}}",
}

const tr = {
  subject: "{{ number }} numaralı siparişiniz alındı",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "<p><strong>{{ number }}</strong> numaralı siparişiniz için teşekkürler.</p>" +
    "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }} — {{ total }}" +
    "{{#each personalization}}<br><small>{{ label }}: {{ value }}</small>{{/each}}</li>" +
    "{{/each}}</ul>" +
    "<p>Ara toplam: {{ subtotal }}<br>" +
    "Kargo: {{ shipping }}<br>" +
    "<strong>Toplam: {{ total }}</strong>" +
    "{{#if tax}}<br>Dahil olan vergi: {{ tax }}{{/if}}" +
    "{{#if discount}}<br>Uygulanan indirim: {{ discount }}{{/if}}</p>" +
    "{{#if paymentTerms}}<p>Ödeme koşulları: {{ paymentTerms }}</p>{{/if}}" +
    '{{#if url}}<p><a href="{{ url }}">Siparişinizi görüntüleyin</a></p>{{/if}}',
  text:
    "Merhaba {{ customerName }},\n\n" +
    "{{ number }} numaralı siparişiniz için teşekkürler.\n" +
    "{{#each lines}}- {{ name }} x {{ quantity }} - {{ total }}" +
    "{{#each personalization}}\n  {{ label }}: {{ value }}{{/each}}\n{{/each}}" +
    "\nAra toplam: {{ subtotal }}\n" +
    "Kargo: {{ shipping }}\nToplam: {{ total }}\n" +
    "{{#if tax}}Dahil olan vergi: {{ tax }}\n{{/if}}" +
    "{{#if discount}}Uygulanan indirim: {{ discount }}\n{{/if}}" +
    "{{#if paymentTerms}}Ödeme koşulları: {{ paymentTerms }}\n{{/if}}" +
    "{{#if url}}\nSiparişinizi görüntüleyin: {{ url }}\n{{/if}}",
}

/** Data used by admin previews and test sends; satisfies `orderPlacedDataSchema`. */
export const orderPlacedSample: OrderPlacedData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  currency: "USD",
  subtotal: "$40.00",
  shipping: "$5.00",
  total: "$45.00",
  lines: [
    {
      name: "Sample item",
      quantity: 1,
      total: "$40.00",
      personalization: [{ label: "engraving", value: "Ada" }],
    },
  ],
  url: "https://example.com/order?token=otk_sample",
}

export const orderPlacedType = {
  code: "order_placed",
  channels: ["email"] as const,
  dataSchema: orderPlacedDataSchema,
  defaultTemplates: { en, tr },
  sample: orderPlacedSample,
} satisfies NotificationTypeDefinition
