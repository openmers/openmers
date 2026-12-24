// `order_placed` notification (15-bildirimler §2): the snapshot is taken from the settled order, so a
// late e-mail still shows the amount that was actually charged. Money is formatted once, at snapshot
// time, because the template language has no formatting helpers.

import { z } from "zod"
import { addressTextLines } from "../../../lib/address"
import { inEveryLanguage } from "../../../lib/locale"
import { formatPrice } from "../../../lib/money"
import { m } from "../../../paraglide/messages.js"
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

/** Formats every amount in the snapshot with the order currency and the notification language. */
export function buildOrderPlacedData(
  source: OrderPlacedSource,
  lang: NotificationLang,
): OrderPlacedData {
  const money = (minor: number) => formatPrice(minor, source.currency, lang)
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
          paymentTerms: m.net_days({ days: source.paymentTermsDays }, { locale: lang }),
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

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_order_is_confirmed({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_thanks_for_your_order({ number: "<strong>{{ number }}</strong>" }, t)}</p>` +
    `{{#if giftCards}}<p>${m.mail_your_gift_card_codes_are_on_your_order({}, t)}</p>{{/if}}` +
    orderSummaryTemplates[t.locale].html,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_thanks_for_your_order({ number: "{{ number }}" }, t)}\n` +
    "{{#if giftCards}}\n" +
    `${m.mail_your_gift_card_codes_are_on_your_order({}, t)}\n{{/if}}` +
    orderSummaryTemplates[t.locale].text,
}))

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
  defaultTemplates,
  sample: orderPlacedSample,
} satisfies NotificationTypeDefinition
