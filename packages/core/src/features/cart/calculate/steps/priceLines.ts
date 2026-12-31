import { priceBefore, resolvePrice } from "../../../pricing"
import { effectiveDefinition } from "../../personalization/schema"
import { surchargePerUnit } from "../../personalization/surcharge"
import type { CartData, CartLineData } from "../../queries/cartData"
import { CartError } from "../../types"
import type { CalcConfig, CartTotals, PricedLine } from "../types"

/**
 * Step 1 (05-sepet §2): `priceSelection` (`resolvePrice`) -> `linePrice`. Unit price = selected
 * list price + personalization surcharge. A line with no price, or no surcharge amount in this
 * currency, is not priced (`unavailable`); it never counts as 0.
 */
export function priceLines(
  data: CartData,
  config: CalcConfig,
): { lines: PricedLine[]; unavailable: CartTotals["unavailable"] } {
  const lines: PricedLine[] = []
  const unavailable: CartTotals["unavailable"] = []
  for (const line of data.lines) {
    if (line.sellable === false) {
      unavailable.push({ lineId: line.id, reason: "NOT_SELLABLE" })
      continue
    }
    if (line.customPrice != null) {
      const agreed = agreedLine(line, line.customPrice, config)
      lines.push(line.gift ? { ...agreed, gift: true, ...worth(line, data, config) } : agreed)
      continue
    }
    const candidates = data.prices.filter((p) => p.variantId === line.variantId)
    const selection = {
      candidates,
      priceLists: config.priceLists,
      quantity: line.quantity,
      currency: data.cart.currency,
      now: config.now,
    }
    const resolved = resolvePrice(selection)
    const def = effectiveDefinition(line.productPersonalization, line.variantPersonalization)
    const surcharge = resolved.ok
      ? surchargePerUnit(def, line.personalization, resolved.price.amount, data.cart.currency)
      : null
    if (!resolved.ok || surcharge === null) {
      unavailable.push({ lineId: line.id, reason: "NO_PRICE" })
      continue
    }
    const { price } = resolved
    const unitPrice = price.amount + surcharge
    const amount = unitPrice * line.quantity
    if (!Number.isSafeInteger(amount))
      throw new CartError("INVALID_INPUT", "line amount is too large")
    const before = priceBefore(price, selection)
    lines.push({
      key: String(line.id),
      lineId: line.id,
      variantId: line.variantId,
      productId: line.productId,
      collectionIds: line.collectionIds,
      quantity: line.quantity,
      priceList: price.priceList,
      priceType: price.type,
      includesTax:
        candidates.find((c) => c.priceList === price.priceList)?.includesTax ??
        config.channel.pricesIncludeTax,
      baseUnitPrice: price.amount,
      surcharge,
      ...(before === null ? {} : { unitPriceBefore: before + surcharge }),
      unitPrice,
      amount,
      taxCategoryId: line.taxCategoryId,
      personalized: line.personalization !== null,
    })
  }
  return { lines, unavailable }
}

/** What a gift costs when it is bought; shown only. */
function worth(line: CartLineData, data: CartData, config: CalcConfig) {
  const resolved = resolvePrice({
    candidates: data.prices.filter((price) => price.variantId === line.variantId),
    priceLists: config.priceLists,
    quantity: line.quantity,
    currency: data.cart.currency,
    now: config.now,
  })
  return resolved.ok ? { unitPriceBefore: resolved.price.amount } : {}
}

/** A draft order's line at the price the shop agreed; it takes no price list and no surcharge. */
function agreedLine(line: CartLineData, unitPrice: number, config: CalcConfig): PricedLine {
  const amount = unitPrice * line.quantity
  if (!Number.isSafeInteger(amount))
    throw new CartError("INVALID_INPUT", "line amount is too large")
  return {
    key: String(line.id),
    lineId: line.id,
    variantId: line.variantId,
    productId: line.productId,
    collectionIds: line.collectionIds,
    quantity: line.quantity,
    priceList: "",
    priceType: "base",
    includesTax: config.channel.pricesIncludeTax,
    baseUnitPrice: unitPrice,
    surcharge: 0,
    unitPrice,
    amount,
    taxCategoryId: line.taxCategoryId,
    personalized: false,
  }
}
