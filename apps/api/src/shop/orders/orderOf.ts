import { RpcError } from "@openmers/contract"
import { getGuestOrder } from "@openmers/core"
import type { ApiContext } from "../../rpc/base"
import { requireCustomer } from "../account/requireCustomer"

/** The order a request names: a guest's by the token of its link, or the signed-in customer's own by id. */
export async function orderOf(
  context: ApiContext,
  input: { token: string } | { orderId: string },
): Promise<{ orderId: string; customerId?: number }> {
  if (!("token" in input)) {
    return { orderId: input.orderId, customerId: requireCustomer(context).id }
  }
  const order = await getGuestOrder(context.platform, {
    token: input.token,
    channelId: context.ctx.channel.id,
  })
  if (!order) throw new RpcError("NOT_FOUND")
  return { orderId: order.publicId }
}
