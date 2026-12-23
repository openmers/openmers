import type { NotificationLang } from "../types"

const LABEL: Record<NotificationLang, string> = { en: "Payment fee", tr: "Ödeme ücreti" }

/**
 * A template the shop edited before orders had a payment fee: without the row its amounts would not add
 * up to the total. The row goes under the shipping amount and shows only when the order has a fee.
 */
export function withPaymentFeeRow(html: string, lang: NotificationLang): string {
  if (/\{\{[^}]*\bpaymentFee\b/.test(html)) return html
  const row = `{{#if paymentFee}}<br>${LABEL[lang]}: {{ paymentFee }}{{/if}}`
  return html.replace(/\{\{\s*shipping\s*\}\}/, (shipping) => shipping + row)
}
