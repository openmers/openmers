import { accountOrderDocumentPath, accountOrderPath, accountOrdersPath } from "./accountRoutes"
import type { ShopClient } from "./api"
import { toAddressModel } from "./checkoutView"
import { t } from "./i18n"
import { type PersonalizationLine, personalizationLines } from "./personalizationValues"
import { formatPrice } from "./present"
import { savedAddressLines } from "./savedAddress"
import { formatShopDate } from "./shopDate"

// Presentation model and pure parsing for the JS-free order pages. No I/O and no Astro, so the
// cursor rules, the detail model and the return form are unit-tested without a request.

export const MAX_CURSOR_LENGTH = 512

type OrderListData = Awaited<ReturnType<ShopClient["orders"]["list"]>>
type OrderData = Awaited<ReturnType<ShopClient["orders"]["get"]>>["order"]
type ReturnSettingsData = Awaited<ReturnType<ShopClient["returns"]["settings"]>>
type ReturnItemData = Awaited<ReturnType<ShopClient["returns"]["list"]>>["items"][number]

function decodeCursorArray(cursor: string): unknown[] | undefined {
  try {
    const bytes = Uint8Array.from(atob(cursor.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
      c.charCodeAt(0),
    )
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return Array.isArray(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * A cursor is accepted only while it is short enough for the contract's `1..512` input and decodes
 * to the array the API issued. `mode` is the catalog sort the API encoded ("default", "name",
 * "search", ...); order cursors omit it and carry `[placedAt, id]`. Anything else is dropped, so a
 * hand-edited `?page=` or `?cursor=` shows the first page instead of the API's 400.
 */
export function validCursor(raw: string | null, mode?: string): string | undefined {
  const cursor = raw?.trim() ?? ""
  if (cursor.length === 0 || cursor.length > MAX_CURSOR_LENGTH) return undefined
  const parsed = decodeCursorArray(cursor)
  if (!parsed) return undefined
  if (mode === undefined) {
    return parsed.length === 2 && Number.isSafeInteger(parsed[0]) && Number.isSafeInteger(parsed[1])
      ? cursor
      : undefined
  }
  return parsed.length === 3 &&
    parsed[0] === mode &&
    (parsed[1] === null || typeof parsed[1] === "string" || typeof parsed[1] === "number") &&
    Number.isSafeInteger(parsed[2])
    ? cursor
    : undefined
}

/** Dates render in the page language, always in the shop's time zone (server-side rendering has no visitor zone). */
export function formatOrderDate(ms: number, lang: string): string {
  return formatShopDate(lang, { dateStyle: "medium" }, ms)
}

export type OrderListRowModel = {
  id: string
  href: string
  number: string
  dateText: string
  state: string
  totalText: string
}

export type OrderListModel = { rows: OrderListRowModel[]; nextPath: string | null }

export function toOrderListModel(
  page: OrderListData,
  lang: string,
  defaultLang: string,
): OrderListModel {
  const base = accountOrdersPath(lang, defaultLang)
  const cursor = validCursor(page.nextCursor)
  return {
    rows: page.items.map((item) => ({
      id: item.id,
      href: accountOrderPath(lang, defaultLang, item.id),
      number: item.number,
      dateText: formatOrderDate(item.placedAt, lang),
      state: item.state,
      totalText: formatPrice(item.totalGross, item.currency, lang),
    })),
    nextPath: cursor ? `${base}?cursor=${encodeURIComponent(cursor)}` : null,
  }
}

export type OrderLineModel = {
  id: string
  name: string
  sku: string | null
  quantity: number
  personalization: PersonalizationLine[]
  /** What a set holds, for the whole line: `2 × Coffee`. */
  contents: string[]
  /** Units the return form may offer; zero means the line cannot be returned. */
  returnableQuantity: number
  unitText: string
  totalText: string
}
/** `subtotal + shipping = total`; discount and tax are already inside those amounts. */
export type OrderTotalsModel = {
  subtotalText: string
  /** `null` when the order has no discount. */
  discountText: string | null
  shippingText: string
  taxText: string
  totalText: string
}
export type OrderPaymentModel = {
  id: string
  state: string
  amountText: string
  /** `null` while nothing is refunded. */
  refundedText: string | null
}
export type OrderFulfillmentModel = {
  state: string
  carrier: string | null
  trackingNumber: string | null
  trackingUrl: string | null
  deliveredText: string | null
}
export type ReturnSummaryModel = {
  id: string
  state: string
  kind: string
  dateText: string
  rejectionReason: string | null
  returnCode: string | null
  carrier: string | null
}
export type ReturnSettingsModel = {
  canRequest: boolean
  description: string
  maxDays: number
  returnAddress: string
}
export type OrderDetailModel = {
  id: string
  number: string
  dateText: string
  state: string
  paymentStatus: string
  fulfillmentStatus: string
  documentPath: string
  /** "Payment terms: Net N days" when the order has company terms; otherwise null. */
  paymentTermsText: string | null
  paymentMethod: string | null
  deliveryLines: string[]
  info: { label: string; value: string }[]
  lines: OrderLineModel[]
  totals: OrderTotalsModel
  payments: OrderPaymentModel[]
  fulfillments: OrderFulfillmentModel[]
  /** Unpaid and unshipped; the API makes the final call when the form is sent. */
  cancellable: boolean
}

/** "Net N days" for a payment-terms value; null when the company has no terms. */
export function paymentTermsText(days: number | null): string | null {
  return days == null ? null : t("Net {days} days", { days })
}

export function toOrderDetailModel(
  order: OrderData,
  lang: string,
  defaultLang: string,
): OrderDetailModel {
  const money = (minor: number) => formatPrice(minor, order.currency, lang)
  const terms = paymentTermsText(order.paymentTermsDays)
  return {
    id: order.id,
    number: order.number,
    dateText: formatOrderDate(order.placedAt, lang),
    state: order.state,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    documentPath: accountOrderDocumentPath(lang, defaultLang, order.id),
    paymentTermsText: terms == null ? null : t("Payment terms: {terms}", { terms }),
    paymentMethod: order.paymentMethod,
    deliveryLines: order.shippingAddress
      ? savedAddressLines(toAddressModel(order.shippingAddress), lang)
      : [],
    info: order.info,
    cancellable:
      order.state === "placed" &&
      order.paymentStatus === "awaiting" &&
      order.fulfillmentStatus === "unfulfilled" &&
      !order.payments.some((p) => p.state === "authorized" || p.state === "settled"),
    lines: order.lines.map((line) => ({
      id: line.id,
      name: line.name,
      sku: line.sku,
      quantity: line.quantity,
      personalization: personalizationLines(line.personalization, line.images),
      contents: line.contents.map((part) => `${part.quantity * line.quantity} × ${part.name}`),
      returnableQuantity: line.returnableQuantity,
      unitText: money(line.unitPriceGross),
      totalText: money(line.unitPriceGross * line.quantity),
    })),
    totals: {
      subtotalText: money(order.totalGross - order.shippingTotal),
      discountText: order.discountTotal > 0 ? money(order.discountTotal) : null,
      shippingText: money(order.shippingTotal),
      taxText: money(order.taxTotal),
      totalText: money(order.totalGross),
    },
    payments: order.payments.map((payment) => ({
      id: payment.id,
      state: payment.state,
      amountText: formatPrice(payment.amount, payment.currency, lang),
      refundedText:
        payment.refunded > 0 ? formatPrice(payment.refunded, payment.currency, lang) : null,
    })),
    fulfillments: order.fulfillments.map((fulfillment) => ({
      state: fulfillment.state,
      carrier: fulfillment.carrier,
      trackingNumber: fulfillment.trackingNumber,
      trackingUrl: fulfillment.trackingUrl,
      deliveredText:
        fulfillment.deliveredAt === null ? null : formatOrderDate(fulfillment.deliveredAt, lang),
    })),
  }
}

export function toReturnSettingsModel(settings: ReturnSettingsData): ReturnSettingsModel {
  return {
    canRequest: settings.customerCanRequest,
    description: settings.description,
    maxDays: settings.maxDays,
    returnAddress: settings.returnAddress,
  }
}

export function toReturnListModel(items: ReturnItemData[], lang: string): ReturnSummaryModel[] {
  return items.map((item) => ({
    id: item.id,
    state: item.state,
    kind: item.kind,
    dateText: formatOrderDate(item.createdAt, lang),
    rejectionReason: item.state === "rejected" ? item.rejectionReason : null,
    returnCode: item.returnCode,
    carrier: item.shipmentCarrier,
  }))
}
