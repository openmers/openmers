import { m } from "../paraglide/messages.js"
import type { ChannelInfo } from "./api"
import type { CartData } from "./cartView"

/** One made-up item, so that the admin can show the look of the checkout. Nothing is stored. */
export function sampleCart({
  currency = "USD",
  country,
}: Pick<ChannelInfo, "currency" | "country">): CartData {
  const amount = 25_000
  return {
    currency,
    prepared: false,
    lines: [
      {
        variant: "sample",
        lineKey: "",
        name: m.sample_product(),
        sku: "SAMPLE",
        slug: null,
        thumb: null,
        quantity: 1,
        quantityRule: null,
        personalization: null,
        labels: {},
        images: {},
        available: true,
        reason: null,
        unitPrice: amount,
        amount,
        discount: 0,
        tax: 0,
        gross: amount,
      },
    ],
    couponCodes: [],
    discounts: [],
    tipPercent: null,
    totals: {
      subtotal: amount,
      discount: 0,
      shipping: 0,
      tax: 0,
      taxAdded: 0,
      tip: 0,
      net: amount,
      gross: amount,
    },
    email: null,
    shippingAddress: null,
    billingAddress: null,
    shippingMethod: null,
    needsShipping: true,
    pickup: [],
    shippingOptions: [],
    paymentMethods: [],
    deliveryCountries: country ? [country] : null,
    version: 0,
  } as unknown as CartData
}
