import { contract, RpcError } from "@openmers/contract"
import { type CartDraft, getCheckoutOptions } from "@openmers/core"
import { shopOutput } from "../../rpc/shopRoute"
import { currentCart, type LoadedCart, loadCart } from "./current"
import { syncGifts } from "./gifts"
import { cartView } from "./view"

export const viewOut = shopOutput(contract.shop.cart.get)

export type Context = Parameters<typeof currentCart>[0]

/** Most pieces of one variant a cart of this channel may hold. */
export const maxQuantity = async ({ ctx }: Context) =>
  (await getCheckoutOptions(ctx.platform.db, ctx.channel.id)).maxQuantity

/** Runs a write against the caller's cart, then returns the recalculated view. */
export async function mutate(
  context: Context,
  write: (cart: LoadedCart) => Promise<unknown>,
  create = false,
  // an order the shop prepared takes an address and, without an agreed fee, a shipping method
  allowed: (draft: CartDraft) => boolean = () => false,
  view = true,
) {
  const cart = await currentCart(context, { create })
  if (!cart) throw new RpcError("NOT_FOUND", { message: "no cart" })
  if (cart.data.cart.draft && !allowed(cart.data.cart.draft)) {
    throw new RpcError("INVALID_INPUT", { message: "this order was prepared by the shop" })
  }
  await write(cart)
  if (!view) return viewOut({ cart: null })
  const written = await loadCart(context, cart.data.cart.publicId)
  const reloaded = written && (await syncGifts(context, written))
  return viewOut(await cartView(context, reloaded, context.ctx.channel, context.ctx.lang))
}
