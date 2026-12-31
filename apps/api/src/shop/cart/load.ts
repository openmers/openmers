import {
  type CartData,
  type CartTotals,
  calculateWithExternalTax,
  externalTaxEnabled,
  type GiftChanges,
  loadCartData,
  resolveBuyingCompany,
  selectPriceLists,
  settleGifts,
} from "@openmers/core"
import { type CommerceConfig, sessionPriceLists } from "../../commerce/config"
import type { ApiContext } from "../../rpc/base"

export type LoadedCart = {
  config: CommerceConfig
  data: CartData
  totals: CartTotals
  /** Gifts to be written, see `syncGifts`. */
  giftChanges?: GiftChanges | null
}

export type Context = Pick<
  ApiContext,
  | "ctx"
  | "customer"
  | "platform"
  | "commerce"
  | "cartSigner"
  | "reqHeaders"
  | "resHeaders"
  | "https"
  | "now"
>

export type LoadCartOptions = {
  /** Chosen order company (`resolveOrderCompany`); its prices and promotions count. */
  companyId?: number | null
  /** Fee of the payment method being used (`paymentFee`). */
  paymentFee?: number
}

/** Cart data (two rounds, `loadCartData`) + totals from in-memory configuration. */
export async function loadCart(
  context: Context,
  cartPublicId: string,
  opts: LoadCartOptions = {},
): Promise<LoadedCart | null> {
  const config = await context.commerce.get(context.now)
  const { channel } = context.ctx
  const promotions = config.promotions.get(channel.id) ?? []
  const stored = await loadCartData(context.platform, {
    cartPublicId,
    lang: context.ctx.lang,
    promotions,
  })
  if (!stored) return null
  // the setting is read only when a port is registered, so the default path adds no round
  const port =
    config.externalTax && (await externalTaxEnabled(context.platform.db, channel.id))
      ? config.externalTax
      : undefined
  const customerId = context.customer?.id ?? stored.cart.customerId
  const company =
    customerId === null
      ? null
      : await resolveBuyingCompany(context.platform, { customerId, companyId: opts.companyId })
  // Company list first, then customer-group lists; `sessionPriceLists` preserves this order and
  // `resolvePrice` breaks same-type/priority ties by it, so the company list wins equal priority.
  const ownPriceLists = selectPriceLists({
    companyPriceListId: company?.priceListId,
    groupPriceListIds: context.customer?.priceListIds ?? [],
  })
  const calc = {
    channel: {
      id: channel.id,
      defaultTaxZoneId: channel.defaultTaxZoneId,
      pricesIncludeTax: channel.pricesIncludeTax,
    },
    promotions,
    shippingMethods: config.shippingMethods,
    tax: config.tax,
    customerGroupIds: context.customer?.groupIds,
    priceLists: sessionPriceLists(config.priceLists, channel.id, ownPriceLists),
    now: context.now,
  }
  const { data, changes } = settleGifts(stored, config.gifts.get(channel.id) ?? [], calc)
  const totals = await calculateWithExternalTax(
    {
      ...data,
      cart: { ...data.cart, companyId: company?.companyId ?? null },
      ...(opts.paymentFee ? { paymentFee: opts.paymentFee } : {}),
    },
    calc,
    port,
  )
  return { config, data, totals, giftChanges: changes }
}
