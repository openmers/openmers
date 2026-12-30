import { TELEGRAM_FIELDS, type TelegramField } from "@openmers/contract/telegramFields"
import {
  Banknote,
  CreditCard,
  Hash,
  type LucideIcon,
  Mail,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  StickyNote,
  Store,
  Truck,
  User,
} from "@openmers/ui/icons"
import type { Variable } from "../../components/VariableList"
import { m } from "../../paraglide/messages.js"

/** Name of each field, the title it stands under in the list, and its icon. */
const NAMES: Record<TelegramField, [label: () => string, section: () => string, icon: LucideIcon]> =
  {
    order_number: [m.tg_f_order_number, m.order, Hash],
    products: [m.tg_f_products, m.order, Package],
    total: [m.tg_f_total, m.order, Banknote],
    payment: [m.tg_f_payment, m.order, CreditCard],
    shipping: [m.tg_f_shipping, m.order, Truck],
    status: [m.tg_f_status, m.order, RefreshCw],
    customer: [m.tg_f_customer, m.customer, User],
    email: [m.tg_f_email, m.customer, Mail],
    phone: [m.tg_f_phone, m.customer, Phone],
    address: [m.tg_f_address, m.customer, MapPin],
    note: [m.tg_f_note, m.customer, StickyNote],
    shop: [m.tg_f_shop, m.store, Store],
  }

export const messageFields = (): Variable[] =>
  TELEGRAM_FIELDS.map((name) => {
    const [label, section, icon] = NAMES[name]
    return { name, label: label(), section: section(), icon }
  })

/** The saved message has a line per line, the editor a paragraph. */
export const toParagraphs = (template: string) =>
  template
    .split("\n")
    .map((line) => `<p>${line}</p>`)
    .join("")
