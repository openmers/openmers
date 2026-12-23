import { contract, RpcError } from "@openmers/contract"
import {
  addLine,
  auditStatement,
  commerceSession,
  createCart,
  createReservation,
  paymentFee,
  resolveOrderCompany,
  settle,
  startCheckout,
  updateCart,
} from "@openmers/core"
import { Hono } from "hono"
import type { z } from "zod"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { withIdempotency } from "../../rpc/idempotency"
import { channelAddressChecker } from "../../shop/cart/checkoutAddress"
import { loadCart } from "../../shop/cart/current"
import { holdMs } from "../../shop/checkout/holdMs"
import { auditActorOf } from "../auditActor"
import { assertOrderInScope, assertOrderVariants, orderCustomer } from "./createAccess"

const create = fromContract(contract.admin.orders.create)
const createOptions = guardOf(contract.admin.orders.createOptions)

type Input = z.infer<typeof contract.admin.orders.create.inputSchema>

/** Only manual methods: a manual order never starts a card or hosted payment. */
async function manualMethods(context: ApiContext) {
  const config = await context.commerce.get(context.now)
  return config.payments
    .forChannel(context.ctx.channel.id)
    .filter((method) => method.handler.kind === "manual")
}

/**
 * The storefront checkout path with the admin's choices: a cart bound to no session (the shopper's
 * own cart is untouched), the server's prices, tax and shipping, then the same reservation and,
 * for methods that settle on confirm, the same settle(). A bank transfer stays a pending transfer
 * until an admin confirms it; nothing is charged here.
 */
async function place(context: ApiContext, input: Input) {
  const { ctx } = context
  const channel = ctx.channel
  const customer = await orderCustomer(context, input.customer)
  await assertOrderVariants(
    context,
    input.lines.map((line) => line.variant),
  )
  const checkAddress = await channelAddressChecker(ctx.platform.db, channel.id)
  const shippingAddress = checkAddress(input.shippingAddress as Record<string, unknown>)
  const billingAddress =
    input.billingAddress === undefined
      ? null
      : checkAddress(input.billingAddress as Record<string, unknown>)
  const companyId = await resolveOrderCompany(context.platform, customer.id, input.company)
  await assertOrderInScope(context, shippingAddress.region ?? null, companyId)
  const method = (await manualMethods(context)).find((m) => m.code === input.paymentMethod)
  if (!method) throw new RpcError("INVALID_INPUT", { message: "unknown payment method" })
  const config = await context.commerce.get(context.now)
  const shipping =
    input.shippingMethod === undefined
      ? null
      : config.shippingMethods.find(
          (m) => m.publicId === input.shippingMethod && m.channelIds.includes(channel.id),
        )
  if (shipping === undefined) {
    throw new RpcError("INVALID_INPUT", { message: "unknown shipping method" })
  }

  // shortcut: a refused order leaves its unbound cart behind; the cart TTL purge removes it.
  const cartPublicId = await createCart(ctx, {
    channelId: channel.id,
    currency: channel.defaultCurrency,
  })
  for (const line of input.lines) {
    await addLine(ctx, { cartPublicId, variantPublicId: line.variant, quantity: line.quantity })
  }
  await updateCart(ctx, {
    cartPublicId,
    patch: { shippingAddress, billingAddress, shippingMethodId: shipping?.id ?? null },
  })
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
    customerNote: input.note ?? null,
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

/** Admin manual orders (`/rpc/admin/orders/create*`). */
export const orderCreateRoutes = new Hono<RpcEnv>()
  .post("/createOptions", createOptions, async (c) => {
    const context = c.var.rpc
    const config = await context.commerce.get(context.now)
    const channelId = context.ctx.channel.id
    return c.json(
      {
        currency: context.ctx.channel.defaultCurrency,
        paymentMethods: (await manualMethods(context)).map((m) => ({
          code: m.code,
          name: m.name,
          settlesOnConfirm: m.handler.settleOnConfirm === true,
          fee: paymentFee(m),
        })),
        shippingMethods: config.shippingMethods
          .filter((m) => m.channelIds.includes(channelId))
          .map((m) => ({ id: m.publicId, name: m.name })),
      },
      200,
    )
  })
  .post("/create", create.guard, create.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const { type, id } = context.ctx.actor
    if (id === undefined || (type !== "admin" && type !== "apiKey" && type !== "app")) {
      throw new RpcError("FORBIDDEN")
    }
    const scope = { actorType: type, actorId: id, key: `orders.create:${input.idempotencyKey}` }
    return c.json(await withIdempotency(context, scope, input, () => place(context, input)), 200)
  })
