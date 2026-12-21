import { RpcError } from "@openmers/contract"
import { assessOrderCompletion, getOrder, listMethodMismatches, orderMoney } from "@openmers/core"
import type { ApiContext } from "../../rpc/base"
import { orderView } from "../../shop/orders/view"
import { adminScope } from "../accessScope"
import { adminCtx } from "../commerceCtx"

/** The admin order page: the order, what may be done with it now, and refused payment events. */
export async function orderDetail(context: ApiContext, orderPublicId: string) {
  const { platform } = context
  const channelId = context.ctx.channel.id
  const order = await getOrder(platform, {
    orderPublicId,
    channelId,
    scope: await adminScope(context, "orders"),
  })
  if (!order) throw new RpcError("NOT_FOUND")
  const paymentWarnings = await listMethodMismatches(platform, { channelId, orderPublicId })
  const view = await orderView(context, order)
  const completion = await assessOrderCompletion(platform, orderPublicId)
  const { methodOf } = await adminCtx(context)
  const money = await orderMoney(platform, { orderPublicId, methodOf })
  return { order: { ...view, ...completion, ...money }, paymentWarnings }
}
