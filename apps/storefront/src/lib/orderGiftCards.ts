import type { ShopClient } from "./api"
import { t } from "./i18n"
import { formatPrice } from "./present"

type Item = Awaited<ReturnType<ShopClient["downloads"]["list"]>>["giftCards"][number]

export type GiftCardModel = { code: string; note: string }

const STATUS: Record<Item["status"], string | null> = {
  active: null,
  redeemed: "Used",
  void: "No longer valid",
}

/** Gift cards of an order page; the codes exist only here, never in a mail. */
export function toGiftCardModels(items: Item[], lang: string): GiftCardModel[] {
  return items.map((item) => {
    const status = STATUS[item.status]
    const amount = formatPrice(item.amount, item.currency, lang)
    return {
      code: item.code ?? `•••• ${item.last4}`,
      note: status ? `${amount} · ${t(status)}` : amount,
    }
  })
}
