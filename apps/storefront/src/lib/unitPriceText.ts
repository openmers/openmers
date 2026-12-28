import { type UnitMeasure, unitPrice } from "@openmers/contract/unitMeasure"
import { formatPrice } from "./money"

/** `€20.00 / 1 l` */
export function unitPriceText(
  amount: number,
  measure: UnitMeasure,
  currency: string,
  lang: string,
): string {
  const unit = measure.perUnit === "m2" ? "m²" : measure.perUnit === "item" ? "" : measure.perUnit
  const per = [measure.perQuantity, unit].filter(Boolean).join(" ")
  return `${formatPrice(unitPrice(amount, measure), currency, lang)} / ${per}`
}
