import { RpcError } from "@openmers/contract"
import {
  type ApprovalState,
  approvalState,
  readOrderCompany,
  requestApproval,
  resolveOrderCompany,
} from "@openmers/core"
import { requireCustomer } from "../account/requireCustomer"
import { currentCart, type LoadedCart } from "../cart/current"

type Context = Parameters<typeof currentCart>[0] & Parameters<typeof requireCustomer>[0]

/** Whether this cart, bought for this company, needs an approver's answer first. */
export async function approvalOf(
  context: Context,
  cart: LoadedCart | null,
  companyId: number | null,
): Promise<ApprovalState> {
  if (!cart || !context.customer || companyId === null) return "none"
  const state = await readOrderCompany(context.platform, context.customer.id, companyId)
  return approvalState({ id: companyId, state }, cart.data, cart.totals)
}

/** `shop.checkout.requestApproval`: the cart waits for an approver; the buyer starts a new one. */
export async function askApproval(context: Context, input: { company?: string; note?: string }) {
  const customer = requireCustomer(context)
  const limit = await context.platform.rateLimit(`approval:customer:${customer.id}`)
  if (!limit.ok) throw new RpcError("RATE_LIMITED", { message: "too many approval requests" })
  const companyId = await resolveOrderCompany(context.platform, customer.id, input.company)
  const cart = await currentCart(context, { companyId })
  if (!cart) throw new RpcError("NOT_FOUND", { message: "no cart" })
  if (companyId === null || (await approvalOf(context, cart, companyId)) !== "needed") {
    throw new RpcError("INVALID_INPUT", { message: "this order needs no approval" })
  }
  await requestApproval(context.ctx, {
    data: cart.data,
    totals: cart.totals,
    companyId,
    customerId: customer.id,
    note: input.note || null,
    lang: context.ctx.lang,
  })
  return { ok: true as const }
}
