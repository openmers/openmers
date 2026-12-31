import { type PricedTier, setPriceOf } from "@openmers/contract/bundlePrice"
import { formatPrice } from "../money"

/** Browser side: works the price of a set out again when another size or color is chosen in it. */
export function priceSet(list: HTMLElement): void {
  const { tier, currency } = JSON.parse(list.dataset.set ?? "{}") as {
    tier: PricedTier
    currency: string
  }
  const money = (amount: number) => formatPrice(amount, currency, document.documentElement.lang)
  let cost = 0
  for (const row of list.querySelectorAll("li")) {
    const unit = row.querySelector<HTMLInputElement | HTMLSelectElement>('[name="unit"]')
    const chosen = unit instanceof HTMLSelectElement ? unit.selectedOptions[0] : unit
    const quantity = Number(row.querySelector<HTMLInputElement>('[name="unit-quantity"]')?.value)
    const price = Number(chosen?.dataset.price) * quantity
    cost += price
    const shown = row.querySelector("[data-part-price]")
    if (shown) shown.textContent = money(price)
  }
  const price = setPriceOf(tier, cost)
  const texts = { price: money(price), was: money(cost), saved: money(cost - price) }
  for (const [name, text] of Object.entries(texts)) {
    const shown = list.closest("form")?.querySelector(`[data-set-${name}]`)
    if (shown) shown.textContent = text
  }
}
