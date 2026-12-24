import { contract } from "@openmers/contract"
import {
  cancelFulfillment,
  createFulfillment,
  deliverOrder as deliverOrderCore,
  type FulfillmentView,
  listFulfillments,
  markDelivered as markDeliveredCore,
  markShipped as markShippedCore,
  shipOrder as shipOrderCore,
  updateTracking as updateTrackingCore,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { adminScope } from "../accessScope"
import { adminCtx } from "../commerceCtx"
import { assertChildOrderAccess } from "../orderAccess"

const list = fromContract(contract.admin.fulfillments.list)
const create = fromContract(contract.admin.fulfillments.create)
const markShipped = fromContract(contract.admin.fulfillments.markShipped)
const markDelivered = fromContract(contract.admin.fulfillments.markDelivered)
const updateTracking = fromContract(contract.admin.fulfillments.updateTracking)
const cancel = fromContract(contract.admin.fulfillments.cancel)
const shipOrder = fromContract(contract.admin.fulfillments.shipOrder)
const deliverOrder = fromContract(contract.admin.fulfillments.deliverOrder)

function view({ publicId, ...rest }: FulfillmentView) {
  return {
    id: publicId,
    ...rest,
    lines: rest.lines.map((l) => ({ orderLineId: l.orderLinePublicId, quantity: l.quantity })),
  }
}

/** Admin fulfillments (`/rpc/admin/fulfillments/*`): channel-scoped shipments of an order. */
export const fulfillmentsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const context = c.var.rpc
    const items = await listFulfillments(context.platform, {
      orderPublicId: c.req.valid("json").orderId,
      channelId: context.ctx.channel.id,
      scope: await adminScope(context, "orders"),
    })
    return c.json({ items: items.map(view) }, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const { ctx } = await adminCtx(context)
    const result = await createFulfillment(ctx, {
      orderPublicId: input.orderId,
      lines: input.lines.map((l) => ({ orderLinePublicId: l.orderLineId, quantity: l.quantity })),
      carrier: input.carrier,
      trackingNumber: input.trackingNumber,
      trackingUrl: input.trackingUrl,
      scope: await adminScope(context, "orders"),
    })
    return c.json({ id: result.publicId }, 200)
  })
  .post("/markShipped", markShipped.guard, markShipped.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    await assertChildOrderAccess(context, "fulfillment", input.id)
    const { ctx } = await adminCtx(context)
    await markShippedCore(ctx, {
      fulfillmentPublicId: input.id,
      carrier: input.carrier,
      trackingNumber: input.trackingNumber,
      trackingUrl: input.trackingUrl,
    })
    return c.json({ ok: true as const }, 200)
  })
  .post("/updateTracking", updateTracking.guard, updateTracking.input, async (c) => {
    const context = c.var.rpc
    const { id, ...parcel } = c.req.valid("json")
    await assertChildOrderAccess(context, "fulfillment", id)
    const { ctx } = await adminCtx(context)
    await updateTrackingCore(ctx, { fulfillmentPublicId: id, ...parcel })
    return c.json({ ok: true as const }, 200)
  })
  .post("/markDelivered", markDelivered.guard, markDelivered.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    await assertChildOrderAccess(context, "fulfillment", input.id)
    const { ctx } = await adminCtx(context)
    await markDeliveredCore(ctx, { fulfillmentPublicId: input.id })
    return c.json({ ok: true as const }, 200)
  })
  .post("/cancel", cancel.guard, cancel.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    await assertChildOrderAccess(context, "fulfillment", input.id)
    const { ctx } = await adminCtx(context)
    await cancelFulfillment(ctx, { fulfillmentPublicId: input.id })
    return c.json({ ok: true as const }, 200)
  })
  .post("/shipOrder", shipOrder.guard, shipOrder.input, async (c) => {
    const context = c.var.rpc
    const { orderId, ...parcel } = c.req.valid("json")
    const { ctx } = await adminCtx(context)
    const scope = await adminScope(context, "orders")
    return c.json(await shipOrderCore(ctx, { orderPublicId: orderId, ...parcel, scope }), 200)
  })
  .post("/deliverOrder", deliverOrder.guard, deliverOrder.input, async (c) => {
    const context = c.var.rpc
    const { ctx } = await adminCtx(context)
    const scope = await adminScope(context, "orders")
    const { orderId } = c.req.valid("json")
    return c.json(await deliverOrderCore(ctx, { orderPublicId: orderId, scope }), 200)
  })
