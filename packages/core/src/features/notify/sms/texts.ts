import { m } from "../../../paraglide/messages.js"
import type { NotificationLang } from "../types"

export type OrderSmsData = {
  number: string
  carrier?: string
  trackingNumber?: string
  trackingUrl?: string
  /** Where an order that is not sent is collected. */
  place?: string
}

type Text = (order: OrderSmsData, t: { locale: NotificationLang }) => string

// Written short: a message over about 155 characters is billed as two.
const parcel = ({ carrier, trackingNumber, trackingUrl }: OrderSmsData) =>
  [carrier, trackingUrl ?? trackingNumber].filter(Boolean).join(" ")

/** Events a buyer hears about by SMS. */
export const SMS_TEXTS = {
  order_placed: ({ number }, t) => m.sms_order_placed({ number }, t),
  order_shipped: (order, t) =>
    m.sms_order_shipped({ number: order.number, parcel: parcel(order) }, t),
  order_ready: ({ number, place }, t) => m.sms_order_ready({ number, place: place ?? "" }, t),
  order_delivered: ({ number }, t) => m.sms_order_delivered({ number }, t),
} as const satisfies Record<string, Text>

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
  return withShop(shop, SMS_TEXTS[type](order, { locale: lang }))
}

export const codeText = (lang: NotificationLang, shop: string | null, code: string): string =>
  withShop(shop, m.sms_code({ code }, { locale: lang }))

const withShop = (shop: string | null, text: string) =>
  shop?.trim() ? `${shop.trim()}: ${text.trim()}` : text.trim()

const SAMPLE: OrderSmsData = {
  number: "1001",
  carrier: "UPS",
  place: "Main Street store",
  trackingUrl: "https://www.ups.com/track?tracknum=1Z999",
}

/** The message as the admin shows it, without the shop's name in front. */
export const smsSample = (type: SmsType, lang: NotificationLang): string =>
  smsText(type, lang, null, SAMPLE)
