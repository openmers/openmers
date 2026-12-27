import type { OrderLineView, OrderView } from "../../orders"

const line = (publicId: string, over: Partial<OrderLineView>): OrderLineView => ({
  publicId,
  name: "Sample item",
  sku: "SKU-1",
  quantity: 1,
  returnableQuantity: 0,
  shippableQuantity: over.quantity ?? 1,
  unitPriceNet: 1_667,
  unitPriceGross: 2_000,
  personalization: null,
  labels: {},
  contents: [],
  warehouses: [],
  ...over,
})

export const SAMPLE_BINS: ReadonlyMap<string, string> = new Map([
  ["sample_1", "A-12"],
  ["sample_2", "B-03"],
])

/** The order a preview prints; it uses every part a document can have. */
export const sampleOrder = (lang: string, currency: string, now: number): OrderView => ({
  publicId: "ord_sample",
  number: "1001",
  state: "placed",
  paymentStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  currency,
  subtotalNet: 5_000,
  taxTotal: 1_083,
  totalGross: 6_500,
  discountTotal: 500,
  shippingTotal: 500,
  paymentFee: 0,
  tip: 0,
  stockException: false,
  hasPersonalization: true,
  placedAt: now,
  tags: ["gift"],
  company: null,
  paymentTermsDays: null,
  lang,
  shippingAddress: {
    firstName: "Ada",
    lastName: "Lovelace",
    addressLine1: "1 Sample Street",
    city: "Berlin",
    postalCode: "10115",
    country: "DE",
  },
  paymentMethod: "Credit card",
  pickup: null,
  lines: [
    line("sample_1", { quantity: 2, personalization: { Engraving: "Ada" } }),
    line("sample_2", {
      name: "Sample set",
      sku: "SET-1",
      contents: [
        { name: "Cup", sku: "CUP-1", quantity: 2 },
        { name: "Plate", sku: "PLATE-1", quantity: 2 },
      ],
    }),
  ],
  payments: [],
  fulfillments: [],
})
