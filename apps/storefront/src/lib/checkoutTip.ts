import type { ShopClient } from "./api"
import type { CartData } from "./cartView"

export type CheckoutTipModel = {
  options: { value: string; label: string; selected: boolean }[]
  currency: string
  /** Decimals of the currency; the form sends them back so the amount reads the same way. */
  digits: number
  /** The amount typed before; empty when the tip is a share or there is none. */
  amountText: string
}

/** The tip form; `null` where the shop takes none. */
export function toTipModel(
  cart: CartData,
  percents: number[] | null | undefined,
  lang: string,
): CheckoutTipModel | null {
  if (!percents) return null
  const { tip } = cart.totals
  const digits =
    new Intl.NumberFormat("en", { style: "currency", currency: cart.currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  const own = tip > 0 && cart.tipPercent === null
  return {
    options: [
      { value: "none", label: "No tip", selected: tip === 0 },
      ...percents.map((percent) => ({
        value: String(percent),
        label: new Intl.NumberFormat(lang, { style: "percent" }).format(percent / 100),
        selected: cart.tipPercent === percent,
      })),
      { value: "amount", label: "Another amount", selected: own },
    ],
    currency: cart.currency,
    digits,
    amountText: own ? (tip / 10 ** digits).toFixed(digits) : "",
  }
}

type Tip = Parameters<ShopClient["cart"]["setTip"]>[0]["tip"]

/** The submitted tip; `undefined` when the typed amount is not one. */
export function readTip(form: FormData): Tip | undefined {
  const text = (name: string) => String(form.get(name) ?? "").trim()
  const choice = text("tip")
  if (choice !== "amount") {
    const percent = Number(choice)
    return Number.isInteger(percent) && percent > 0 ? { percent } : null
  }
  const digits = Number(text("digits"))
  const typed = text("amount").replace(",", ".")
  if (!/^\d{1,9}(\.\d+)?$/.test(typed) || !(digits >= 0 && digits <= 4)) return undefined
  const amount = Math.round(Number(typed) * 10 ** digits)
  return amount > 0 ? { amount } : null
}
