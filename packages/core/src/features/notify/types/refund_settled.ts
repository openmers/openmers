// `refund_settled` notification (15-bildirimler §2, 06-payments §5): money is formatted once, at
// snapshot time, because the template language has no formatting helpers. The locale follows the
// order's notification language.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { formatPrice } from "../../../lib/money"
import { m } from "../../../paraglide/messages.js"
import type { NotificationLang, NotificationTypeDefinition } from "./registry"

export const refundSettledDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  currency: z.string(),
  amount: z.string(),
})

export type RefundSettledData = z.infer<typeof refundSettledDataSchema>

export type RefundSettledSource = {
  number: string
  customerName: string
  currency: string
  amount: number
}

/** Formats the refunded amount with the refund currency and the notification language. */
export function buildRefundSettledData(
  source: RefundSettledSource,
  lang: NotificationLang,
): RefundSettledData {
  return {
    number: source.number,
    customerName: source.customerName,
    currency: source.currency,
    amount: formatPrice(source.amount, source.currency, lang),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_refund_issued_for_order({ number: "{{ number }}" }, t),
  html:
    `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
    `<p>${m.mail_we_refunded_for_order({ amount: "<strong>{{ amount }}</strong>", number: "<strong>{{ number }}</strong>" }, t)}</p>`,
  text:
    `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
    `${m.mail_we_refunded_for_order({ amount: "{{ amount }}", number: "{{ number }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `refundSettledDataSchema`. */
export const refundSettledSample: RefundSettledData = {
  number: "ORD-1001",
  customerName: "Ada Lovelace",
  currency: "USD",
  amount: "$45.00",
}

export const refundSettledType = {
  code: "refund_settled",
  channels: ["email"] as const,
  dataSchema: refundSettledDataSchema,
  defaultTemplates,
  sample: refundSettledSample,
} satisfies NotificationTypeDefinition
