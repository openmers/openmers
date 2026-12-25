import { BUILT_IN_CALCULATORS, type CurrencyArgs, quoteShipping } from "../../../shipping"
import type { Address } from "../../../tax"
import type { CartAddress, CartData } from "../../queries/cartData"
import type { CalcConfig, ShippingTotals } from "../types"

/**
 * Zone input from the cart address; `null` without a country. The shop API stores `country`,
 * older rows and fixtures use `country_code`, so both are read.
 */
export function toAddress(address: CartAddress | null): Address | null {
  const country = address?.country ?? address?.country_code
  if (typeof country !== "string" || country === "") return null
  const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null)
  const postalCode = text(address?.postalCode)
  return { country, region: text(address?.region), ...(postalCode ? { postalCode } : {}) }
}

/**
 * Step 3 (05-sepet §2): eligible methods + fee (`quoteShipping`, pure). `subtotal` is the
 * discounted line total, for free-over-amount. If the cart's selected method is not among the
 * options the method is `null` and the fee 0 (tax/discount fields are filled by later steps).
 */
export function shipCart(data: CartData, config: CalcConfig, subtotal: number): ShippingTotals {
  const sellable = new Map(data.stock.map((s) => [`${s.locationId}:${s.variantId}`, s.sellable]))
  const quote = quoteShipping({
    methods: payableIn(data, config),
    channelId: data.cart.channelId,
    lines: data.lines.map((l) => ({
      variantId: l.variantId,
      quantity: l.quantity,
      physical: l.physical,
      baseVariantId: l.baseVariantId,
      unitFactor: l.unitFactor,
      parts: l.parts,
      trackInventory: l.trackInventory,
      weight: l.weight,
      length: l.length,
      width: l.width,
      height: l.height,
    })),
    address: toAddress(data.cart.shippingAddress),
    zones: config.tax.zones,
    fallbackZoneId: data.defaultShippingZoneId ?? null,
    subtotal,
    packageWeight: data.shippingOptions?.packageWeight,
    rules: data.shippingOptions?.rules,
    collections: new Set(data.lines.flatMap((l) => l.collections ?? [])),
    ownCurrency: !data.defaultCurrency || data.cart.currency === data.defaultCurrency,
    stockAt: (location, variant) => sellable.get(`${location}:${variant}`) ?? 0,
  })
  // an agreed fee is for one method, so the others are not offered next to it
  const agreed = data.cart.draft?.shippingAmount
  const options =
    agreed == null
      ? quote.options
      : quote.options.flatMap((o) =>
          o.methodId === data.cart.shippingMethodId ? [{ ...o, amount: agreed }] : [],
        )
  const chosen = options.find((o) => o.methodId === data.cart.shippingMethodId)
  const amount = chosen?.amount ?? 0
  return {
    needsShipping: quote.needsShipping,
    options,
    methodId: chosen?.methodId ?? null,
    ...(chosen?.renamed ? { methodName: chosen.name } : {}),
    amount,
    discount: 0,
    net: amount,
    tax: 0,
    gross: amount,
  }
}

/**
 * Fees and free-over thresholds in the cart's currency. The method's own arguments mean the channel
 * default currency; `calculatorArgs.currencies[code]` holds a full argument set for another one and
 * wins when present. A method with no fee in the cart's currency is not offered: an amount is never
 * converted or read in the wrong currency. A free flat method costs nothing anywhere and stays.
 */
function payableIn(data: CartData, config: CalcConfig): CalcConfig["shippingMethods"] {
  const { currency } = data.cart
  const isDefault = !data.defaultCurrency || currency === data.defaultCurrency
  return config.shippingMethods.flatMap((m) => {
    // a least amount is in the default currency, like the fees
    if (!isDefault && typeof m.checkerArgs?.minOrder === "number") return []
    if (!BUILT_IN_CALCULATORS.has(m.calculatorCode)) return [m]
    const own = (m.calculatorArgs.currencies as CurrencyArgs | undefined)?.[currency]
    if (own) return [{ ...m, calculatorArgs: own }]
    const free = m.calculatorCode === "flat" && m.calculatorArgs.amount === 0
    return isDefault || free ? [m] : []
  })
}
