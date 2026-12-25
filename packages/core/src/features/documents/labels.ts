import { type Locale, localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"

export type DocumentLang = Locale

/** Order language wins; one we have no texts in falls back to English. */
export const documentLang: (lang: string | null | undefined) => DocumentLang = localeOf

export function labelsFor(locale: DocumentLang) {
  const t = { locale }
  return {
    orderSummary: m.doc_order_summary({}, t),
    packingSlip: m.doc_packing_slip({}, t),
    deliveryNote: m.doc_delivery_note({}, t),
    shipTo: m.doc_ship_to({}, t),
    order: m.doc_order({}, t),
    date: m.doc_date({}, t),
    item: m.doc_item({}, t),
    sku: m.doc_sku({}, t),
    shelf: m.doc_shelf({}, t),
    qty: m.doc_qty({}, t),
    unitPrice: m.doc_unit_price({}, t),
    lineTotal: m.doc_line_total({}, t),
    discount: m.doc_discount({}, t),
    shipping: m.doc_shipping({}, t),
    paymentFee: m.doc_payment_fee({}, t),
    tip: m.doc_tip({}, t),
    tax: m.doc_tax({}, t),
    personalized: m.doc_personalized({}, t),
    total: m.doc_total({}, t),
    signature: m.doc_signature({}, t),
    deliveryDate: m.doc_delivery_date({}, t),
    returnLabel: m.doc_return_label({}, t),
    returnNumber: m.doc_return_number({}, t),
    customer: m.doc_customer({}, t),
    reason: m.doc_reason({}, t),
    status: m.doc_status({}, t),
    returnTo: m.doc_return_to({}, t),
    salesAgreement: m.doc_sales_agreement({}, t),
    seller: m.doc_seller({}, t),
    buyer: m.doc_buyer({}, t),
    billTo: m.doc_bill_to({}, t),
    payment: m.doc_payment({}, t),
    pickList: m.doc_pick_list({}, t),
    nothingToPick: m.doc_nothing_to_pick({}, t),
    image: m.doc_image({}, t),
    orders: m.doc_orders({}, t),
    tags: m.doc_tags({}, t),
  }
}

export type Labels = ReturnType<typeof labelsFor>
