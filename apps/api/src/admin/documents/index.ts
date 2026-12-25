import { contract, RpcError } from "@openmers/contract"
import {
  buildReturnLabel,
  ensureAgreement,
  generateDocument,
  generateOwnDocument,
  generatePackingSlips,
  generatePickList,
  getOrder,
  getReturn,
  loadStoreBrand,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { adminScope } from "../accessScope"
import { documentTemplateRoutes } from "./templates"

const get = fromContract(contract.admin.documents.get)
const batch = fromContract(contract.admin.documents.batch)
const pickList = fromContract(contract.admin.documents.pickList)
const own = fromContract(contract.admin.documents.own)
const agreement = fromContract(contract.admin.documents.agreement)
const returnLabel = fromContract(contract.admin.documents.returnLabel)

/** The orders the admin may see; one they may not reads as missing. */
async function visibleOrders(context: ApiContext, ids: string[]) {
  const orders = []
  for (const orderPublicId of ids) {
    const order = await getOrder(context.platform, {
      orderPublicId,
      channelId: context.ctx.channel.id,
      scope: await adminScope(context, "orders"),
    })
    if (!order) throw new RpcError("NOT_FOUND")
    orders.push(order)
  }
  return orders
}

/**
 * Admin documents (`/rpc/admin/documents/*`): printable order HTML, channel- and record-scoped like
 * `admin.orders.get`; another channel's order reads as missing.
 */
export const documentsRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const order = await getOrder(context.platform, {
      orderPublicId: input.orderId,
      channelId: context.ctx.channel.id,
      scope: await adminScope(context, "orders"),
    })
    if (!order) throw new RpcError("NOT_FOUND")
    const channelName = context.ctx.channel.statementName ?? context.ctx.channel.code
    return c.json(
      await generateDocument(context.ctx, {
        kind: input.kind,
        order,
        channelName,
        timezone: context.ctx.channel.timezone,
        store: await loadStoreBrand(context.platform, context.ctx.channel.id),
      }),
      200,
    )
  })
  .post("/agreement", agreement.guard, agreement.input, async (c) => {
    const context = c.var.rpc
    const { orderId } = c.req.valid("json")
    const order = await getOrder(context.platform, {
      orderPublicId: orderId,
      channelId: context.ctx.channel.id,
      scope: await adminScope(context, "orders"),
    })
    const document = order && (await ensureAgreement(context.ctx, orderId))
    if (!document) throw new RpcError("NOT_FOUND", { message: "this order has no sales agreement" })
    return c.json(document, 200)
  })
  .post("/batch", batch.guard, batch.input, async (c) => {
    const context = c.var.rpc
    const orders = await visibleOrders(context, c.req.valid("json").orderIds)
    const channelName = context.ctx.channel.statementName ?? context.ctx.channel.code
    const store = await loadStoreBrand(context.platform, context.ctx.channel.id)
    return c.json(
      await generatePackingSlips(context.ctx, {
        orders,
        channelName,
        timezone: context.ctx.channel.timezone,
        store,
      }),
      200,
    )
  })
  .post("/pickList", pickList.guard, pickList.input, async (c) => {
    const context = c.var.rpc
    const orders = await visibleOrders(context, c.req.valid("json").orderIds)
    const { statementName, code } = context.ctx.channel
    return c.json(
      await generatePickList(context.ctx, { orders, channelName: statementName ?? code }),
      200,
    )
  })
  .post("/own", own.guard, own.input, async (c) => {
    const context = c.var.rpc
    const { orderId, id } = c.req.valid("json")
    const [order] = await visibleOrders(context, [orderId])
    if (!order) throw new RpcError("NOT_FOUND")
    const { id: channelId, statementName, code } = context.ctx.channel
    const channelName = statementName ?? code
    const store = await loadStoreBrand(context.platform, channelId)
    return c.json(await generateOwnDocument(context.ctx, id, { order, channelName, store }), 200)
  })
  .route("/templates", documentTemplateRoutes)
  .post("/returnLabel", returnLabel.guard, returnLabel.input, async (c) => {
    const context = c.var.rpc
    const channelId = context.ctx.channel.id
    const item = await getReturn(
      { platform: context.platform, channelId },
      c.req.valid("json").returnId,
    )
    const order = await getOrder(context.platform, {
      orderPublicId: item.orderPublicId,
      channelId,
      scope: await adminScope(context, "orders"),
    })
    if (!order) throw new RpcError("NOT_FOUND")
    const channelName = context.ctx.channel.statementName ?? context.ctx.channel.code
    const store = await loadStoreBrand(context.platform, channelId)
    return c.json(
      buildReturnLabel(item, order, channelName, store, context.ctx.channel.timezone),
      200,
    )
  })
