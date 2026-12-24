import { RpcError } from "@openmers/contract"
import {
  auditStatement,
  commerceSession,
  createReservation,
  paymentFee,
  settle,
  startCheckout,
} from "@openmers/core"
import type { ApiContext } from "../../rpc/base"
import { loadCart } from "../../shop/cart/current"
import { holdMs } from "../../shop/checkout/holdMs"
import { requireTerms } from "../../shop/checkout/requireTerms"
import { auditActorOf } from "../auditActor"

/** Only manual methods: a manual order never starts a card or hosted payment. */
export async function manualMethods(context: ApiContext) {
  const config = await context.commerce.get(context.now)
  return config.payments
    .forChannel(context.ctx.channel.id)
    .filter((method) => method.handler.kind === "manual")
}

type Method = Awaited<ReturnType<typeof manualMethods>>[number]

/**
 * Orders the cart for this customer with a manual method: the storefront's reservation and, for
 * methods that settle on confirm, its settle(). A bank transfer stays a pending transfer until an
 * admin confirms it; nothing is charged here.
 */
export async function placeCart(
  context: ApiContext,
  input: {
    cartPublicId: string
    customer: { id: number; publicId: string; email: string | null }
    method: Method
    companyId: number | null
    note: string | null
  },
) {
  const { cartPublicId, customer, method, companyId, note } = input
  const { ctx } = context
  const { channel } = ctx
  await requireTerms(context, method, companyId, "admin")
  const groups = await commerceSession(context.platform, customer.id)
  const buyer = {
    ...context,
    customer: { id: customer.id, publicId: customer.publicId, ...groups },
  }
  const priced = await loadCart(buyer, cartPublicId, { companyId })
  const fee = paymentFee(method)
  // nothing due means nothing is collected at the door, so there is no fee either
  const cart =
    fee > 0 && priced && priced.totals.gross > 0
      ? await loadCart(buyer, cartPublicId, { companyId, paymentFee: fee })
      : priced
  if (!cart) throw new RpcError("NOT_FOUND", { message: "cart not found" })
  const data = {
    ...cart.data,
    cart: { ...cart.data.cart, customerId: customer.id, email: customer.email },
  }
  const expiresAt = context.now + holdMs(method)
  const { publicId } = await createReservation(ctx, {
    data,
    totals: cart.totals,
    paymentMethodId: method.id,
    expiresAt,
    source: "admin",
    companyId,
    customerNote: note,
  })
  // As at the storefront: nothing due means no payment step, the order is placed at once.
  const payable = cart.totals.gross
  const start =
    payable > 0
      ? await startCheckout(ctx, method, {
          publicId,
          amount: payable,
          currency: cart.totals.currency,
          ...(customer.email ? { email: customer.email } : {}),
        })
      : null
  const placed =
    payable <= 0 || method.handler.settleOnConfirm
      ? await settle(ctx, { reservationPublicId: publicId })
      : null
  await context.platform.atomic([
    auditStatement(
      context.platform.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "orders:create",
        entityType: placed ? "order" : "checkout_reservation",
        entityPublicId: placed ? placed.orderPublicId : publicId,
        channelId: channel.id,
        after: {
          reservation: publicId,
          customer: customer.publicId,
          method: method.code,
          gross: cart.totals.gross,
        },
        requestId: context.requestId,
      },
      context.now,
    ),
  ])
  return {
    reservation: publicId,
    expiresAt,
    order: placed ? { id: placed.orderPublicId, number: placed.number } : null,
    instructions: placed || !start || !("instructions" in start) ? null : { ...start.instructions },
    totals: { currency: cart.totals.currency, gross: cart.totals.gross },
  }
}
