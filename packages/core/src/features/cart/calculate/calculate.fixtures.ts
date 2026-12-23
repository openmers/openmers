import type { CompiledPromotion } from "../../promotions"
import type { CartData, CartLineData } from "../queries/cartData"
import type { CalcConfig } from "./types"

export const NOW = 1_700_000_000_000
export const ENGRAVING = {
  enabled: true,
  fields: [{ key: "engraving", type: "text" }],
  surcharge: [{ when: "engraving", amount: { USD: 1000, EUR: 900 } }],
}

export function line(id: number, over: Partial<CartLineData> = {}): CartLineData {
  return {
    id,
    variantId: id,
    variantPublicId: `var_${id}`,
    name: `Product ${id}`,
    sku: `SKU-${id}`,
    productId: id,
    quantity: 1,
    lineKey: "",
    personalization: null,
    customFields: null,
    productPersonalization: ENGRAVING,
    variantPersonalization: null,
    taxCategoryId: 1,
    physical: true,
    trackInventory: true,
    weight: 500,
    length: null,
    width: null,
    height: null,
    ...over,
  }
}

export function data(lines: CartLineData[], currency = "USD"): CartData {
  const price = (variantId: number, amount: number, cur: string) => ({
    variantId,
    priceList: `prl_${cur}`,
    type: "base" as const,
    priority: 0,
    startsAt: null,
    endsAt: null,
    status: "active" as const,
    includesTax: false,
    minQty: 1,
    amount,
    compareAtAmount: null,
    currency: cur,
  })
  return {
    cart: {
      id: 1,
      publicId: "cart_1",
      channelId: 1,
      customerId: null,
      companyId: null,
      status: "active",
      currency,
      shippingAddress: { country_code: "DE" },
      billingAddress: null,
      shippingMethodId: 7,
      couponCodes: [],
      email: null,
      version: 0,
    },
    lines,
    prices: [price(1, 5000, "USD"), price(2, 3333, "USD"), price(1, 4500, "EUR")],
    stock: [],
    promoData: {},
  }
}

/** 10% off every line; optional shipping discount. */
export function tenPercent(shippingOff = 0): CompiledPromotion {
  return {
    id: 1,
    publicId: "prm_1",
    name: "10",
    priority: 0,
    startsAt: null,
    endsAt: null,
    couponCode: null,
    uniqueCodes: false,
    usageLimit: null,
    perCustomerLimit: null,
    used: 0,
    stackable: true,
    classes: ["product"],
    combinesWith: null,
    applyToContract: false,
    channelIds: new Set([1]),
    conditions: [],
    actions: [
      (s) => [
        ...s.lines.map((l) => ({
          target: "line" as const,
          lineKey: l.line.key,
          amount: Math.round(l.remaining / 10),
        })),
        { target: "shipping" as const, amount: shippingOff },
      ],
    ],
    requires: [],
  }
}

export function config(promotions: CompiledPromotion[] = []): CalcConfig {
  return {
    channel: { id: 1, defaultTaxZoneId: null, pricesIncludeTax: false },
    promotions,
    shippingMethods: [
      {
        id: 7,
        publicId: "shm_7",
        name: "Flat",
        zoneId: null,
        checkerCode: null,
        checkerArgs: null,
        calculatorCode: "flat",
        calculatorArgs: { amount: 500 },
        taxCategoryId: 1,
        pickupLocationId: null,
        channelIds: [1],
      },
    ],
    tax: {
      zones: [{ id: 1, publicId: "zon_1", name: "DE", members: [{ country: "DE", region: null }] }],
      categories: [{ id: 1, code: "standard", name: "Standard" }],
      rates: [
        {
          id: 1,
          publicId: "txr_1",
          zoneId: 1,
          taxCategoryId: 1,
          customerGroupId: null,
          rateBp: 1900,
        },
      ],
    },
    now: NOW,
  }
}
