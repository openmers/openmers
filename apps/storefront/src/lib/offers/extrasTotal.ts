import { formatPrice } from "../money"

/** Browser side: prices of the ticked extras, of the chosen size or color, and what they add up to. */
export function runExtras(list: HTMLElement): void {
  const { currency = "USD" } = list.dataset
  const money = (amount: number) => formatPrice(amount, currency, document.documentElement.lang)
  const total = list.querySelector<HTMLElement>("[data-extras-total]")
  const show = () => {
    let sum = 0
    for (const row of list.querySelectorAll<HTMLElement>("[data-extra]")) {
      const choice = row.querySelector<HTMLSelectElement>("select")?.selectedOptions[0]
      const { price, was } = (choice ?? row).dataset
      const shown = row.querySelector("[data-extra-price]")
      const before = row.querySelector("[data-extra-was]")
      if (choice && shown) shown.textContent = money(Number(price))
      if (choice && before) before.textContent = money(Number(was))
      if (row.querySelector<HTMLInputElement>('[name="extra"]')?.checked) sum += Number(price)
    }
    if (!total) return
    total.hidden = sum === 0
    const amount = total.querySelector("[data-amount]")
    if (amount) amount.textContent = `+${money(sum)}`
  }
  list.addEventListener("change", show)
  show()
}
