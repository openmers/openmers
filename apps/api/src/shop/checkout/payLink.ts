import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { loadCart, setCartCookie } from "../cart/current"

/**
 * `/api/pay/:token`: the link of an order the shop prepared. It puts that order's cart into the
 * visitor's browser and opens the checkout. A wrong or used link just opens the cart page.
 */
export const payLinkRoute = new Hono<RpcEnv>().get("/:token", shopContext, async (c) => {
  const context = c.var.rpc
  context.resHeaders?.set("cache-control", "no-store")
  // the token pays an order, so it must not leave with the next request
  context.resHeaders?.set("referrer-policy", "no-referrer")
  const cartPublicId = await context.cartSigner.verify(c.req.param("token"))
  const cart = cartPublicId ? await loadCart(context, cartPublicId) : null
  const usable =
    cart?.data.cart.draft &&
    cart.data.cart.status === "active" &&
    cart.data.cart.channelId === context.ctx.channel.id
  if (!cartPublicId || !usable) return c.redirect("/cart", 303)
  await setCartCookie(context, cartPublicId)
  return c.redirect("/checkout", 303)
})
