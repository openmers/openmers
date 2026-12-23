// `order_placed` notification (15-bildirimler §2): the snapshot is taken from the settled order, so a
// late e-mail still shows the amount that was actually charged. Money is formatted once, at snapshot
// time, because the template language has no formatting helpers.
import { z } from "zod"
import { addressTextLines } from "../../../lib/address"
import { formatPrice } from "../../../lib/money"
import { orderSummaryTemplates } from "./orderSummary"
import { personalizationRows } from "./personalization"
import type { NotificationLang, NotificationTypeDefinition } from "./registry"

export const orderPlacedDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  currency: z.string(),
  subtotal: z.string(),
  shipping: z.string(),
  /** Charged for the payment method, e.g. cash on delivery. */
  paymentFee: z.string().optional(),
  tip: z.string().optional(),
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
      /** Pieces of a set, for the whole line. */
      contents: z.array(z.object({ name: z.string(), quantity: z.number() })).default([]),
    }),
  ),
  /** Name of the payment method the buyer chose. */
  paymentMethod: z.string().optional(),
  /** Delivery address as printed lines; omitted when nothing ships. */
  address: z.array(z.object({ line: z.string() })).optional(),
  /** Guest order id; delivery signs it into `url`, never stored with the token. */
  order: z.string().optional(),
  /** The same id for a buyer with an account: `url` is then their own order page. */
  accountOrder: z.string().optional(),
  url: z.string().optional(),
  /** The order holds gift cards; their codes are only shown on the order page. */
  giftCards: z.boolean().optional(),
})

export type OrderPlacedData = z.infer<typeof orderPlacedDataSchema>

export type OrderPlacedSource = {
  number: string
  currency: string
  shippingTotal: number
  /** The part of `shippingTotal` charged for the payment method. */
  paymentFee?: number | null
  /** Extra for the staff; in `totalGross` only. */
  tip?: number | null
  totalGross: number
  taxTotal?: number | null
  discountTotal?: number | null
  paymentTermsDays?: number | null
  customerName: string
  paymentMethod?: string | null
  shippingAddress?: Record<string, unknown> | null
  lines: readonly {
    name: string
    quantity: number
    unitPriceGross: number
    personalization?: Record<string, unknown> | null
    /** What one piece of a set holds. */
    setParts?: readonly { name: string; quantity: number }[] | null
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
  const address = addressTextLines(source.shippingAddress ?? null, lang)
  const lineGross = source.lines.map((line) => line.unitPriceGross * line.quantity)
  return {
    number: source.number,
    customerName: source.customerName,
    currency: source.currency,
    // not the sum of the lines: unit prices are rounded, and the rows must add up to the total
    subtotal: money(source.totalGross - source.shippingTotal - (source.tip ?? 0)),
    shipping: money(source.shippingTotal - (source.paymentFee ?? 0)),
    ...(source.paymentFee ? { paymentFee: money(source.paymentFee) } : {}),
    ...(source.tip ? { tip: money(source.tip) } : {}),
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
    ...(source.paymentMethod ? { paymentMethod: source.paymentMethod } : {}),
    ...(address.length > 0 ? { address: address.map((line) => ({ line })) } : {}),
    lines: source.lines.map((line, index) => ({
      name: line.name,
      quantity: line.quantity,
      total: money(lineGross[index] ?? 0),
      personalization: personalizationRows(line.personalization),
      contents: (line.setParts ?? []).map(({ name, quantity }) => ({
        name,
        quantity: quantity * line.quantity,
      })),
    })),
  }
}

const en = {
  subject: "Your order {{ number }} is confirmed",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "<p>Thanks for your order <strong>{{ number }}</strong>.</p>" +
    "{{#if giftCards}}<p>Your gift card codes are on your order page.</p>{{/if}}" +
    orderSummaryTemplates.en.html,
  text:
    "Hi {{ customerName }},\n\n" +
    "Thanks for your order {{ number }}.\n" +
    "{{#if giftCards}}\nYour gift card codes are on your order page.\n{{/if}}" +
    orderSummaryTemplates.en.text,
}

const tr = {
  subject: "{{ number }} numaralı siparişiniz alındı",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "<p><strong>{{ number }}</strong> numaralı siparişiniz için teşekkürler.</p>" +
    "{{#if giftCards}}<p>Hediye kartı kodlarınız sipariş sayfanızda.</p>{{/if}}" +
    orderSummaryTemplates.tr.html,
  text:
    "Merhaba {{ customerName }},\n\n" +
    "{{ number }} numaralı siparişiniz için teşekkürler.\n" +
    "{{#if giftCards}}\nHediye kartı kodlarınız sipariş sayfanızda.\n{{/if}}" +
    orderSummaryTemplates.tr.text,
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
      contents: [],
    },
  ],
  paymentMethod: "Credit card",
  address: [{ line: "Ada Lovelace" }, { line: "1 Sample Street" }, { line: "10115 Berlin" }],
  url: "https://example.com/order?token=otk_sample",
}

export const orderPlacedType = {
  code: "order_placed",
  channels: ["email"] as const,
  dataSchema: orderPlacedDataSchema,
  defaultTemplates: { en, tr },
  sample: orderPlacedSample,
} satisfies NotificationTypeDefinition
