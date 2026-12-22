import type { NotificationLang } from "../types"

export type OrderSmsData = {
  number: string
  carrier?: string
  trackingNumber?: string
  trackingUrl?: string
}

type Text = (order: OrderSmsData) => string

// Written short: a message over about 155 characters is billed as two.
const parcel = ({ carrier, trackingNumber, trackingUrl }: OrderSmsData) =>
  [carrier, trackingUrl ?? trackingNumber].filter(Boolean).join(" ")

/** Events a buyer hears about by SMS. */
export const SMS_TEXTS = {
  order_placed: {
    en: ({ number }) => `We received your order ${number}. Thank you!`,
    tr: ({ number }) => `${number} numaralı siparişinizi aldık. Teşekkür ederiz!`,
  },
  order_shipped: {
    en: (order) => `Your order ${order.number} is on its way. ${parcel(order)}`,
    tr: (order) => `${order.number} numaralı siparişiniz kargoya verildi. ${parcel(order)}`,
  },
  order_delivered: {
    en: ({ number }) => `Your order ${number} was delivered.`,
    tr: ({ number }) => `${number} numaralı siparişiniz teslim edildi.`,
  },
} as const satisfies Record<string, Record<NotificationLang, Text>>

export type SmsType = keyof typeof SMS_TEXTS

export const SMS_TYPES = Object.keys(SMS_TEXTS) as SmsType[]

export const isSmsType = (type: unknown): type is SmsType =>
  typeof type === "string" && Object.hasOwn(SMS_TEXTS, type)

export function smsText(
  type: SmsType,
  lang: NotificationLang,
  shop: string | null,
  order: OrderSmsData,
): string {
  const text = SMS_TEXTS[type][lang](order).trim()
  return shop?.trim() ? `${shop.trim()}: ${text}` : text
}

const SAMPLE: OrderSmsData = {
  number: "1001",
  carrier: "UPS",
  trackingUrl: "https://www.ups.com/track?tracknum=1Z999",
}

/** The message as the admin shows it, without the shop's name in front. */
export const smsSample = (type: SmsType, lang: NotificationLang): string =>
  smsText(type, lang, null, SAMPLE)
