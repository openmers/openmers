import { contract, RpcError } from "@openmers/contract"
import {
  type AfterTaken,
  addLine,
  afterOffer,
  answerAfterOffer,
  type CartAddress,
  updateCart,
} from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { currentCart } from "../cart/current"
import { type Context, maxQuantity } from "../cart/mutate"
import { orderOf } from "../orders/orderOf"

const shape = contract.shop.offers
const afterOut = shopOutput(shape.after)

/** Puts a taken offer into the cart, with its code and, in an empty one, where the order went. */
async function intoCart(context: Context, variant: string, taken: AfterTaken): Promise<void> {
  const loaded = await currentCart(context, { create: true })
  if (!loaded) throw new RpcError("NOT_FOUND", { message: "no cart" })
  const { publicId: cartPublicId, couponCodes, shippingAddress, email } = loaded.data.cart
  const { version } = await addLine(context.ctx, {
    cartPublicId,
    variantPublicId: variant,
    quantity: taken.quantity,
    max: await maxQuantity(context),
  })
  const address = shippingAddress
    ? {}
    : {
        shippingAddress: taken.shippingAddress as CartAddress | null,
        billingAddress: taken.billingAddress as CartAddress | null,
        email: email ?? taken.email,
      }
  await updateCart(context.ctx, {
    cartPublicId,
    version,
    patch: { ...address, couponCodes: [...couponCodes, ...(taken.code ? [taken.code] : [])] },
  })
}

/** Products offered on the page after an order, mounted under `/rpc/shop/offers`. */
export const afterRoutes = new Hono<RpcEnv>()
  .post("/after", shopInput(shape.after), async (c) => {
    const context = c.var.rpc
    const { orderId, customerId } = await orderOf(context, c.req.valid("json"))
    const answer = await afterOffer(context.ctx, { orderPublicId: orderId, customerId })
    return c.json(afterOut(answer), 200)
  })
  .post("/answer", shopInput(shape.answer), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const { orderId: orderPublicId, customerId } = await orderOf(context, input)
    const order = { orderPublicId, customerId }
    const { id: publicId, step, variant } = input
    const taken = await answerAfterOffer(context.ctx, { ...order, publicId, step, variant })
    if (taken && variant) {
      try {
        await intoCart(context, variant, taken)
      } catch (error) {
        await taken.undo()
        throw error
      }
    }
    return c.json(afterOut(await afterOffer(context.ctx, order)), 200)
  })
