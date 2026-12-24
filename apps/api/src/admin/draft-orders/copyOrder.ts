import { RpcError } from "@openmers/contract"
import { type DraftOrderInput, orderForCopy } from "@openmers/core"
import type { ApiContext } from "../../rpc/base"
import { assertOrderAccess } from "../orderAccess"
import { orderCustomer } from "../orders/createAccess"

/**
 * An order as the start of a new draft. What is still sold takes today's price; a free item, and one
 * that is no longer sold, keeps the name and price it had.
 */
export async function copyOrder(context: ApiContext, id: string): Promise<DraftOrderInput> {
  await assertOrderAccess(context, id)
  const { channel, platform } = context.ctx
  const order = await orderForCopy(platform, { orderPublicId: id, channelId: channel.id })
  if (!order) throw new RpcError("NOT_FOUND")
  // a customer who was erased or whom this admin may not see is chosen again by hand
  const customer = await orderCustomer(context, order.customerId).catch((error: unknown) => {
    if (error instanceof RpcError && error.code === "NOT_FOUND") return null
    throw error
  })
  const units = new Map<number, number>()
  for (const line of order.lines) {
    if (line.onSale) {
      units.set(line.variantId, (units.get(line.variantId) ?? 0) + line.quantity)
    }
  }
  const { shippingMethods } = await context.commerce.get(context.now)
  const method = shippingMethods.find(
    (m) => m.id === order.shippingMethodId && m.channelIds.includes(channel.id),
  )
  return {
    customerId: customer?.id ?? null,
    email: customer?.email ?? null,
    currency: order.currency,
    lines: [
      ...[...units].map(([variantId, quantity]) => ({ variantId, quantity, unitPrice: null })),
      ...order.lines
        .filter((line) => !line.onSale)
        .map(({ name, physical, quantity, unitPrice }) => ({
          variantId: null,
          name: name.slice(0, 200),
          physical,
          quantity,
          unitPrice,
        })),
    ],
    discount: null,
    shippingMethodId: method?.id ?? null,
    shippingAmount: null,
    shippingAddress: customer
      ? (order.shippingAddress as DraftOrderInput["shippingAddress"])
      : null,
    billingAddress: customer ? (order.billingAddress as DraftOrderInput["billingAddress"]) : null,
    note: `Copy of order ${order.number}`,
  }
}
