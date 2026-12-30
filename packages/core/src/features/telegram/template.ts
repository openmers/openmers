import type { TelegramField } from "@openmers/contract/telegramFields"
import { escapeHtml } from "../../lib/html"
import type { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"

/** Leaves room for the end of a message; a long order is cut, the admin shows the rest. */
const TEXT_MAX = 3500
const FIELD = /\{\{\s*([a-z_]+)\s*\}\}/g

export type TelegramValues = Record<TelegramField, string>

/** The message as long as the owner has not written one. */
export function defaultTemplate(locale: ReturnType<typeof localeOf>): string {
  const write = { locale }
  return [
    m.mail_new_order({ number: "{{order_number}}" }, write),
    "",
    "{{products}}",
    "",
    m.mail_total({ total: "{{total}}" }, write),
    m.mail_payment({ paymentMethod: "{{payment}}" }, write),
    m.mail_warehouse_shipping({ method: "{{shipping}}" }, write),
    "",
    m.mail_customer({ customerName: "{{customer}}" }, write),
    "{{email}}",
    m.tg_note({ note: "{{note}}" }, write),
    "",
    `${m.mail_delivery_address({}, write)} {{address}}`,
  ].join("\n")
}

/**
 * Fills the fields in as HTML for Telegram, with the first line in bold. A line whose fields are all
 * empty goes, so an order without shipping has no "Shipping method:" with nothing behind it.
 */
export function fillTemplate(template: string, values: TelegramValues): string {
  const known = values as Record<string, string | undefined>
  const text = template
    .split("\n")
    .filter((line) => {
      const fields = [...line.matchAll(FIELD)].map(([, name = ""]) => known[name])
      return fields.length === 0 || fields.some((value) => value !== "")
    })
    .join("\n")
    .replace(FIELD, (written, name: string) => known[name] ?? written)
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  const cut = !text
    ? values.order_number
    : text.length > TEXT_MAX
      ? `${text.slice(0, TEXT_MAX)}…`
      : text
  const [first = "", ...rest] = cut.split("\n")
  return [`<b>${escapeHtml(first)}</b>`, ...rest.map(escapeHtml)].join("\n")
}
