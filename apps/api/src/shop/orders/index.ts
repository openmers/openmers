import { contract, RpcError } from "@openmers/contract"
import {
  cancelOrder,
  generateDocument,
  getGuestOrder,
  getOrder,
  listOrders,
  loadStoreBrand,
  type OrderView,
  orderTelegram,
  sendOrderLink,
} from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { requireCustomer } from "../account/requireCustomer"
import { orderSummary, orderView } from "./view"

const shape = contract.shop.orders
const listOut = shopOutput(shape.list)
const orderOut = shopOutput(shape.get)
const documentOut = shopOutput(shape.document)

/** The order with its messages on Telegram, for the page of the buyer. */
async function orderPage(
  { platform, ctx, now }: RpcEnv["Variables"]["rpc"],
  order: OrderView,
  signedIn: boolean,
) {
  const telegram = await orderTelegram(platform, {
    channelId: ctx.channel.id,
    orderPublicId: order.publicId,
    signedIn,
    now,
  })
  return orderOut({ order: { ...(await orderView({ platform, now }, order)), telegram } })
}

/**
 * Shop orders (`/rpc/shop/orders/*`). Own orders only: the customer filter is part of the query, so
 * another customer's order is 404. Guests read with the revocable `otk_…` token; `ord_…` alone is never
 * enough. `document` follows the same ownership rules and writes nothing for an order it cannot see.
 */
export const ordersRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/list", shopInput(shape.list), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const page = await listOrders(context.platform, {
      channelId: context.ctx.channel.id,
      customerId: customer.id,
      ...c.req.valid("json"),
    })
    return c.json(
      listOut({ items: page.items.map(orderSummary), nextCursor: page.nextCursor }),
      200,
    )
  })
  .post("/get", shopInput(shape.get), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const order = await getOrder(context.platform, {
      orderPublicId: c.req.valid("json").id,
      channelId: context.ctx.channel.id,
      customerId: customer.id,
    })
    if (!order) throw new RpcError("NOT_FOUND")
    return c.json(await orderPage(context, order, true), 200)
  })
  .post("/cancel", shopInput(shape.cancel), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const { ctx } = context
    const r = await cancelOrder(
      {
        platform: ctx.platform,
        now: ctx.now,
        actor: ctx.actor,
        requestId: ctx.requestId,
        channelId: ctx.channel.id,
      },
      // nothing settled may be cancelled here, so no refund ever needs a payment method
      { orderPublicId: c.req.valid("json").id, customerId: customer.id, methodOf: () => undefined },
    )
    if (!r.cancelled) throw new RpcError("CONFLICT", { message: "order state changed" })
    return c.json({ ok: true as const }, 200)
  })
  .post("/guest", shopInput(shape.guest), async (c) => {
    const context = c.var.rpc
    const order = await getGuestOrder(context.platform, {
      token: c.req.valid("json").token,
      channelId: context.ctx.channel.id,
    })
    if (!order) throw new RpcError("NOT_FOUND")
    return c.json(await orderPage(context, order, false), 200)
  })
  .post("/sendLink", shopInput(shape.sendLink), async (c) => {
    const { platform, ctx } = c.var.rpc
    if (!(await platform.rateLimit(`orderLink:ip:${c.get("client")}`)).ok) {
      throw new RpcError("RATE_LIMITED", { message: "too many requests" })
    }
    const at = { platform, now: ctx.now, channelId: ctx.channel.id }
    await sendOrderLink(at, c.req.valid("json"))
    return c.json({ ok: true as const }, 200)
  })
  .post("/document", shopInput(shape.document), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const channelId = context.ctx.channel.id
    const order =
      "token" in input
        ? await getGuestOrder(context.platform, { token: input.token, channelId })
        : await getOrder(context.platform, {
            orderPublicId: input.id,
            channelId,
            customerId: requireCustomer(context).id,
          })
    if (!order) throw new RpcError("NOT_FOUND")
    const channelName = context.ctx.channel.statementName ?? context.ctx.channel.code
    const store = await loadStoreBrand(context.platform, channelId)
    const doc = await generateDocument(context.ctx, {
      kind: "order_summary",
      order,
      channelName,
      timezone: context.ctx.channel.timezone,
      store,
    })
    return c.json(documentOut(doc), 200)
  })
