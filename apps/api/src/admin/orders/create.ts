import { contract, RpcError } from "@openmers/contract"
import { addLine, createCart, paymentFee, resolveOrderCompany, updateCart } from "@openmers/core"
import { Hono } from "hono"
import type { z } from "zod"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { withIdempotency } from "../../rpc/idempotency"
import { channelAddressChecker } from "../../shop/cart/checkoutAddress"
import { assertOrderInScope, assertOrderVariants, orderCustomer } from "./createAccess"
import { manualMethods, placeCart } from "./placeCart"

const create = fromContract(contract.admin.orders.create)
const createOptions = guardOf(contract.admin.orders.createOptions)

type Input = z.infer<typeof contract.admin.orders.create.inputSchema>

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
  return placeCart(context, {
    cartPublicId,
    customer,
    method,
    companyId,
    note: input.note ?? null,
  })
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
