export type DocumentLang = "en" | "tr"

export type Labels = {
  orderSummary: string
  packingSlip: string
  deliveryNote: string
  shipTo: string
  order: string
  date: string
  item: string
  sku: string
  shelf: string
  qty: string
  unitPrice: string
  lineTotal: string
  discount: string
  shipping: string
  paymentFee: string
  tip: string
  tax: string
  personalized: string
  total: string
  signature: string
  deliveryDate: string
  returnLabel: string
  returnNumber: string
  customer: string
  reason: string
  status: string
  returnTo: string
  salesAgreement: string
  seller: string
  buyer: string
  billTo: string
  payment: string
}

const EN: Labels = {
  orderSummary: "Order summary",
  packingSlip: "Packing slip",
  deliveryNote: "Delivery note",
  shipTo: "Ship to",
  order: "Order",
  date: "Date",
  item: "Item",
  sku: "SKU",
  shelf: "Shelf",
  qty: "Qty",
  unitPrice: "Unit price",
  lineTotal: "Line total",
  discount: "Discount (already applied)",
  shipping: "Shipping",
  paymentFee: "Payment fee",
  tip: "Tip",
  tax: "Tax (included)",
  personalized: "Personalized",
  total: "Total",
  signature: "Signature",
  deliveryDate: "Delivery date",
  returnLabel: "Return label",
  returnNumber: "Return",
  customer: "Customer",
  reason: "Reason",
  status: "Status",
  returnTo: "Return to",
  salesAgreement: "Sales agreement",
  seller: "Seller",
  buyer: "Buyer",
  billTo: "Billing address",
  payment: "Payment",
}

const TR: Labels = {
  orderSummary: "Sipariş özeti",
  packingSlip: "Paketleme listesi",
  deliveryNote: "Teslimat fişi",
  shipTo: "Teslimat adresi",
  order: "Sipariş",
  date: "Tarih",
  item: "Ürün",
  sku: "Stok kodu",
  shelf: "Raf",
  qty: "Adet",
  unitPrice: "Birim fiyat",
  lineTotal: "Satır tutarı",
  discount: "İndirim (uygulandı)",
  shipping: "Kargo",
  paymentFee: "Ödeme ücreti",
  tip: "Bahşiş",
  tax: "Vergi (dahil)",
  personalized: "Kişiselleştirilmiş",
  total: "Toplam",
  signature: "İmza",
  deliveryDate: "Teslim tarihi",
  returnLabel: "İade etiketi",
  returnNumber: "İade",
  customer: "Müşteri",
  reason: "Neden",
  status: "Durum",
  returnTo: "İade adresi",
  salesAgreement: "Satış sözleşmesi",
  seller: "Satıcı",
  buyer: "Alıcı",
  billTo: "Fatura adresi",
  payment: "Ödeme",
}

const CATALOG: Record<DocumentLang, Labels> = { en: EN, tr: TR }

/** Order language wins; anything other than `tr` falls back to `en`. */
export function documentLang(lang: string | null | undefined): DocumentLang {
  return typeof lang === "string" && lang.toLowerCase().startsWith("tr") ? "tr" : "en"
}

export function labelsFor(lang: DocumentLang): Labels {
  return CATALOG[lang]
}
