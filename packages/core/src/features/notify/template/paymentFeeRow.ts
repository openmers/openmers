import type { NotificationLang } from "../types"

const ROWS: Record<"tip" | "paymentFee", Record<NotificationLang, string>> = {
  tip: { en: "Tip", tr: "Bahşiş" },
  paymentFee: { en: "Payment fee", tr: "Ödeme ücreti" },
}

/**
 * A template the shop edited before orders had a payment fee or a tip: without the row its amounts
 * would not add up to the total. It goes under the shipping amount and shows only when there is one.
 */
export function withPaymentFeeRow(html: string, lang: NotificationLang): string {
  let out = html
  for (const key of ["tip", "paymentFee"] as const) {
    if (new RegExp(`\\{\\{[^}]*\\b${key}\\b`).test(html)) continue
    const row = `{{#if ${key}}}<br>${ROWS[key][lang]}: {{ ${key} }}{{/if}}`
    out = out.replace(/\{\{\s*shipping\s*\}\}/, (shipping) => shipping + row)
  }
  return out
}
