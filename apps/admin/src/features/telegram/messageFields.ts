import { TELEGRAM_FIELDS, type TelegramField } from "@openmers/contract/telegramFields"
import type { Variable } from "../../components/VariableList"
import { m } from "../../paraglide/messages.js"

/** Name of each field and the title it stands under in the list. */
const NAMES: Record<TelegramField, [label: () => string, section: () => string]> = {
  order_number: [m.tg_f_order_number, m.order],
  products: [m.tg_f_products, m.order],
  total: [m.tg_f_total, m.order],
  payment: [m.tg_f_payment, m.order],
  shipping: [m.tg_f_shipping, m.order],
  customer: [m.tg_f_customer, m.customer],
  email: [m.tg_f_email, m.customer],
  phone: [m.tg_f_phone, m.customer],
  address: [m.tg_f_address, m.customer],
  note: [m.tg_f_note, m.customer],
  shop: [m.tg_f_shop, m.store],
}

export const messageFields = (): Variable[] =>
  TELEGRAM_FIELDS.map((name) => {
    const [label, section] = NAMES[name]
    return { name, label: label(), section: section() }
  })

/** The saved message has a line per line, the editor a paragraph. */
export const toParagraphs = (template: string) =>
  template
    .split("\n")
    .map((line) => `<p>${line}</p>`)
    .join("")
