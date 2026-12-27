import {
  adoptCart,
  type CartData,
  type CartTotals,
  calculateWithExternalTax,
  createCart,
  externalTaxEnabled,
  findCustomerCart,
  loadCartData,
  mergeIntoGuestCart,
  resolveBuyingCompany,
  selectPriceLists,
  setCartCurrency,
} from "@openmers/core"
import { CART_COOKIE, cartCookie, readCookie } from "../../auth/cartToken"
import { type CommerceConfig, sessionPriceLists } from "../../commerce/config"
import type { ApiContext } from "../../rpc/base"

export type LoadedCart = { config: CommerceConfig; data: CartData; totals: CartTotals }

type Ctx = Pick<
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

/**
 * A cart this caller may use: active, this channel, and its own (guest cart ↔ no session). An order
 * the shop prepared is for whoever holds its link.
 */
function usable(context: Ctx, data: CartData): boolean {
  return (
    data.cart.status === "active" &&
    data.cart.channelId === context.ctx.channel.id &&
    (Boolean(data.cart.draft) || data.cart.customerId === (context.customer?.id ?? null))
  )
}

/** The order goes to the one who pays it: the signed-in customer, or the e-mail given as a guest. */
const forPayer = (context: Ctx, loaded: LoadedCart): LoadedCart => ({
  ...loaded,
  data: {
    ...loaded.data,
    cart: { ...loaded.data.cart, customerId: context.customer?.id ?? null },
  },
})

export async function setCartCookie(context: Ctx, publicId: string): Promise<void> {
  const value = await context.cartSigner.sign(publicId)
  context.resHeaders?.append("set-cookie", cartCookie(value, context.https))
}

export type LoadCartOptions = {
  /** Chosen order company (`resolveOrderCompany`); its prices and promotions count. */
  companyId?: number | null
  /** Fee of the payment method being used (`paymentFee`). */
  paymentFee?: number
}

/** Cart data (two rounds, `loadCartData`) + totals from in-memory configuration. */
export async function loadCart(
  context: Ctx,
  cartPublicId: string,
  opts: LoadCartOptions = {},
): Promise<LoadedCart | null> {
  const config = await context.commerce.get(context.now)
  const { channel } = context.ctx
  const promotions = config.promotions.get(channel.id) ?? []
  const data = await loadCartData(context.platform, {
    cartPublicId,
    lang: context.ctx.lang,
    promotions,
  })
  if (!data) return null
  // the setting is read only when a port is registered, so the default path adds no round
  const port =
    config.externalTax && (await externalTaxEnabled(context.platform.db, channel.id))
      ? config.externalTax
      : undefined
  const customerId = context.customer?.id ?? data.cart.customerId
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
  const totals = await calculateWithExternalTax(
    {
      ...data,
      cart: { ...data.cart, companyId: company?.companyId ?? null },
      ...(opts.paymentFee ? { paymentFee: opts.paymentFee } : {}),
    },
    {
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
    },
    port,
  )
  return { config, data, totals }
}

/** The cart priced again with the fee of the chosen payment method, when it has one. */
export async function withPaymentFee(
  context: Ctx,
  cart: LoadedCart,
  paymentFee: number,
  companyId: number | null,
): Promise<LoadedCart> {
  // nothing due means nothing is collected at the door, so there is no fee either
  if (paymentFee === 0 || cart.totals.gross === 0) return cart
  const opts = { companyId: companyId ?? undefined, paymentFee }
  return (await loadCart(context, cart.data.cart.publicId, opts)) ?? cart
}

/** An empty cart follows the visitor's currency; one with items only when the shop no longer sells in its own. */
async function syncCartCurrency(
  context: Ctx,
  loaded: LoadedCart,
  opts: LoadCartOptions,
): Promise<LoadedCart> {
  const { currency } = loaded.data.cart
  const withLines = !context.ctx.channel.currencies.includes(currency)
  if (currency === context.ctx.currency || (loaded.data.lines.length > 0 && !withLines)) {
    return loaded
  }
  const changed = await setCartCurrency(context.ctx, {
    cartPublicId: loaded.data.cart.publicId,
    currency: context.ctx.currency,
    withLines,
  })
  if (!changed) return loaded
  return (await loadCart(context, loaded.data.cart.publicId, opts)) ?? loaded
}

const unpriced = (cart: LoadedCart) =>
  cart.totals.unavailable.filter((line) => line.reason === "NO_PRICE").length

/**
 * The shopper picked another market: their cart is priced in its currency from now on. A cart with a
 * line that has no price there keeps its currency, so picking a market never breaks a checkout.
 */
export async function followMarketCurrency(context: Ctx): Promise<void> {
  const cart = await currentCart(context)
  const { currency } = context.ctx
  if (!cart || cart.data.cart.draft || cart.data.cart.currency === currency) return
  const { publicId: cartPublicId, currency: before } = cart.data.cart
  if (!(await setCartCurrency(context.ctx, { cartPublicId, currency, withLines: true }))) return
  const switched = await loadCart(context, cartPublicId)
  if (switched && unpriced(switched) > unpriced(cart)) {
    await setCartCurrency(context.ctx, { cartPublicId, currency: before, withLines: true })
  }
}

/**
 * The caller's cart. Fast path: the signed `om_c` cookie names a usable cart → two rounds. Signed
 * in without a usable cookie cart: the customer's own active cart; when they have none, the guest cart
 * from the cookie is adopted, and a guest cart with lines takes over the lines of theirs. `create`
 * makes an empty cart.
 */
export async function currentCart(
  context: Ctx,
  opts: { create?: boolean } & LoadCartOptions = {},
): Promise<LoadedCart | null> {
  const raw = readCookie(context.reqHeaders, CART_COOKIE)
  const fromCookie = raw ? await context.cartSigner.verify(raw) : null
  const cookieCart = fromCookie ? await loadCart(context, fromCookie, opts) : null
  if (cookieCart && usable(context, cookieCart.data)) {
    // shopping on starts a cart of one's own; the prepared order stays reachable by its link
    if (cookieCart.data.cart.draft) {
      if (!opts.create) return forPayer(context, cookieCart)
      return ownCart(context, null, null, opts)
    }
    return syncCartCurrency(context, cookieCart, opts)
  }

  return ownCart(context, cookieCart, fromCookie, opts)
}

/** The signed-in customer's cart, the guest cart taken over, or a new one. */
async function ownCart(
  context: Ctx,
  cookieCart: LoadedCart | null,
  fromCookie: string | null,
  opts: { create?: boolean } & LoadCartOptions,
): Promise<LoadedCart | null> {
  const { customer } = context
  const channelId = context.ctx.channel.id
  let publicId: string | null = null
  if (customer) {
    publicId = await findCustomerCart(context.platform, { customerId: customer.id, channelId })
    const guest =
      cookieCart?.data.cart.customerId === null && cookieCart.data.cart.channelId === channelId
    if (
      publicId &&
      guest &&
      cookieCart.data.lines.length > 0 &&
      (await mergeIntoGuestCart(context.ctx, {
        guestPublicId: cookieCart.data.cart.publicId,
        earlierPublicId: publicId,
        customerId: customer.id,
      }))
    ) {
      publicId = cookieCart.data.cart.publicId
    }
    if (
      !publicId &&
      guest &&
      cookieCart &&
      (await adoptCart(context.ctx, {
        cartPublicId: cookieCart.data.cart.publicId,
        customerId: customer.id,
      }))
    ) {
      publicId = cookieCart.data.cart.publicId
    }
  }
  if (!publicId && opts.create) {
    publicId = await createCart(context.ctx, {
      channelId,
      currency: context.ctx.currency,
      customerId: customer?.id ?? null,
    })
  }
  if (!publicId) return null
  if (publicId !== fromCookie) await setCartCookie(context, publicId)
  const loaded = await loadCart(context, publicId, opts)
  return loaded ? syncCartCurrency(context, loaded, opts) : null
}
