import type { TelegramField } from "@openmers/contract/telegramFields"
import { escapeHtml } from "../../lib/html"
import type { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import { telegramMarkup } from "./markup"

/** Telegram takes 4,096 characters; a long order is cut, the admin shows the rest. */
const TEXT_MAX = 3500
const FIELD = /\{\{\s*([a-z_]+)\s*\}\}/g

export type TelegramValues = Record<TelegramField, string>

/** The message, as `telegramMarkup` writes it, as long as the owner has not written one. */
export function defaultTemplate(locale: ReturnType<typeof localeOf>): string {
  const write = { locale }
  return [
    `<b>${m.mail_new_order({ number: "{{order_number}}" }, write)}</b>`,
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
    "",
    m.tg_status({ status: "{{status}}" }, write),
  ].join("\n")
}

/** What the shop shows of a value at most; the products get the room that is left. */
const VALUE_MAX = 400

const short = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text

/**
 * Fills the fields in as HTML for Telegram. A line whose fields are all empty goes, so an order
 * without shipping has no "Shipping method:" with nothing behind it.
 */
export function fillTemplate(template: string, values: TelegramValues): string {
  const written = telegramMarkup(template)
  const fields = [...written.matchAll(FIELD)].map(([, name = ""]) => name)
  const known: Record<string, string | undefined> = {}
  for (const [name, value] of Object.entries(values)) known[name] = short(value, VALUE_MAX)
  const others = fields.filter((name) => name !== "products").map((name) => known[name] ?? "")
  const times = Math.max(1, fields.length - others.length)
  const room = TEXT_MAX - written.replace(/<[^>]*>/g, "").length - others.join("").length
  known.products = short(values.products, Math.max(0, Math.floor(room / times)))
  const text = written
    .split("\n")
    .filter((line) => {
      const inLine = [...line.matchAll(FIELD)].map(([, name = ""]) => known[name])
      return inLine.length === 0 || inLine.some((value) => value !== "")
    })
    .join("\n")
    .replace(FIELD, (field, name: string) => escapeHtml(known[name] ?? field))
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return text || escapeHtml(values.order_number)
}
