import type { ChannelInfo } from "../api"
import { type CartData, toCartModel } from "../cartView"
import { formatPrice } from "../present"
import { cartProgress } from "./cartProgress"
import type { OfferOf } from "./loadOffers"
import { loadOfferProducts } from "./offerProducts"

/** Everything the drawer shows of a cart. */
export async function cartDrawerView(
  offer: OfferOf<"cart">,
  data: CartData | null,
  info: ChannelInfo,
  lang: string,
) {
  const quantity = data?.lines.reduce((sum, line) => sum + (line.gift ? 0 : line.quantity), 0) ?? 0
  const { config } = offer
  const { currency: shopCurrency = "USD" } = info
  const currency = data?.currency ?? shopCurrency
  const subtotal = data?.totals.subtotal ?? 0
  const progress = data?.prepared
    ? null
    : cartProgress(config, { subtotal, quantity, currency }, shopCurrency)
  const left = progress?.next?.left ?? 0
  const suggestions = data?.prepared
    ? []
    : await loadOfferProducts(offer.products, lang, info.defaultLang)
  const inCart = new Set(data?.lines.map(({ variant }) => variant))
  return {
    cart: toCartModel(data, lang, info.defaultLang),
    quantity,
    progress,
    leftText: config.basis === "amount" ? formatPrice(left, currency, lang) : String(left),
    savedText:
      data && data.totals.discount > 0 ? formatPrice(data.totals.discount, currency, lang) : null,
    suggestions: suggestions.filter(({ variants }) => !variants.some(({ id }) => inCart.has(id))),
  }
}
export type CartDrawerView = Awaited<ReturnType<typeof cartDrawerView>>
