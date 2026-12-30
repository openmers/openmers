/** What the message about a new order can say, written as `{{total}}`. */
export const TELEGRAM_FIELDS = [
  "order_number",
  "products",
  "total",
  "payment",
  "shipping",
  "status",
  "customer",
  "email",
  "phone",
  "address",
  "note",
  "shop",
] as const

export type TelegramField = (typeof TELEGRAM_FIELDS)[number]

export const TELEGRAM_TEMPLATE_MAX = 4000
