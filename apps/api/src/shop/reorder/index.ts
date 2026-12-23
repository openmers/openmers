import { contract, RpcError } from "@openmers/contract"
import {
  addLine,
  CartError,
  getCheckoutOptions,
  getGuestOrder,
  loadReorderLines,
} from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { requireCustomer } from "../account/requireCustomer"
import { currentCart } from "../cart/current"

const shape = contract.shop.reorder
const applyOut = shopOutput(shape.apply)

const SKIPPED_CART_CODES = new Set([
  "NOT_FOUND",
  "INVALID_INPUT",
  "PERSONALIZATION_INVALID",
  "PERSONALIZATION_NOT_ALLOWED",
])

/**
 * Buy again (`/rpc/shop/reorder/*`): adds the caller's past order lines to the current cart. The
 * signed-in customer names their own order id; a guest sends the order's `otk_…` token. Every add
 * goes through the normal cart rules, so current prices and stock apply and no old price is
 * copied. Lines that cannot be re-added are reported by name instead of failing the request.
 */
export const reorderRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/apply", shopInput(shape.apply), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    let orderId: string
    let customerId: number | undefined
    if ("token" in input) {
      const order = await getGuestOrder(context.platform, {
        token: input.token,
        channelId: context.ctx.channel.id,
      })
      if (!order) throw new RpcError("NOT_FOUND")
      orderId = order.publicId
    } else {
      customerId = requireCustomer(context).id
      orderId = input.orderId
    }
    const existing = await currentCart(context)
    const lines = await loadReorderLines(context.platform, {
      orderPublicId: orderId,
      channelId: context.ctx.channel.id,
      customerId,
      inCart: existing?.data.lines ?? [],
    })
    if (!lines) throw new RpcError("NOT_FOUND")
    const cart = existing ?? (await currentCart(context, { create: true }))
    if (!cart) throw new RpcError("NOT_FOUND", { message: "no cart" })

    const { platform, channel } = context.ctx
    const max = (await getCheckoutOptions(platform.db, channel.id)).maxQuantity
    let added = 0
    const skipped: string[] = []
    for (const line of lines) {
      if (!line.available) {
        skipped.push(line.name)
        continue
      }
      try {
        await addLine(context.ctx, {
          cartPublicId: cart.data.cart.publicId,
          variantPublicId: line.variantPublicId,
          quantity: line.quantity,
          max,
          personalization: line.personalization ?? undefined,
        })
        added += 1
      } catch (error) {
        if (error instanceof CartError && SKIPPED_CART_CODES.has(error.code)) {
          skipped.push(line.name)
          continue
        }
        throw error
      }
    }
    return c.json(applyOut({ added, skipped }), 200)
  })
