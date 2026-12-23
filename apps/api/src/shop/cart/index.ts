import { contract, RpcError } from "@openmers/contract"
import {
  addLine,
  addMany,
  type CartDraft,
  parseQuickOrderCsv,
  promotionOfCode,
  removeLine,
  updateCart,
  updateLine,
} from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { channelAddressChecker, shareTaxId } from "./checkoutAddress"
import { currentCart, followMarketCurrency, type LoadedCart, loadCart } from "./current"
import { cartView } from "./view"

type Context = Parameters<typeof currentCart>[0]

const shape = contract.shop.cart
const viewOut = shopOutput(shape.get)
const addManyOut = shopOutput(shape.addMany)

/** Runs a write against the caller's cart, then returns the recalculated view. */
async function mutate(
  context: Context,
  write: (cart: LoadedCart) => Promise<unknown>,
  create = false,
  // an order the shop prepared takes an address and, without an agreed fee, a shipping method
  allowed: (draft: CartDraft) => boolean = () => false,
) {
  const cart = await currentCart(context, { create })
  if (!cart) throw new RpcError("NOT_FOUND", { message: "no cart" })
  if (cart.data.cart.draft && !allowed(cart.data.cart.draft)) {
    throw new RpcError("INVALID_INPUT", { message: "this order was prepared by the shop" })
  }
  await write(cart)
  const reloaded = await loadCart(context, cart.data.cart.publicId)
  return viewOut(await cartView(context, reloaded, context.ctx.channel.id, context.ctx.lang))
}

/**
 * Shop cart (`/rpc/shop/cart/*`): every write returns the recalculated view. Coupons must belong to a
 * live channel promotion (stored upper-case, once); a shipping method must be linked to the channel
 * (zone eligibility is decided by `calculate`); addresses follow the address book's country rules.
 */
export const cartRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/get", async (c) => {
    const context = c.var.rpc
    const view = await cartView(
      context,
      await currentCart(context),
      context.ctx.channel.id,
      context.ctx.lang,
    )
    return c.json(viewOut(view), 200)
  })
  .post("/followMarket", async (c) => {
    await followMarketCurrency(c.var.rpc)
    return c.json({ ok: true as const }, 200)
  })
  .post("/addLine", shopInput(shape.addLine), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const view = await mutate(
      context,
      (cart) =>
        addLine(context.ctx, {
          cartPublicId: cart.data.cart.publicId,
          variantPublicId: input.variant,
          quantity: input.quantity,
          personalization: input.personalization,
          version: input.version,
        }),
      true,
    )
    return c.json(view, 200)
  })
  .post("/addMany", shopInput(shape.addMany), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    // Cookie-less requests get a fresh cart every time, so the per-cart key alone never trips.
    const ip = await context.platform.rateLimit(`quickOrder:ip:${c.get("client")}`)
    if (!ip.ok) throw new RpcError("RATE_LIMITED", { message: "too many quick orders" })
    const parsed = parseQuickOrderCsv(input.csv)
    let results: { sku: string; quantity: number; status: string; code?: string }[] = []
    const view = await mutate(
      context,
      async (cart) => {
        // One request writes up to 500 lines, so it gets its own per-cart budget on top of the IP one.
        const limit = await context.platform.rateLimit(`quickOrder:cart:${cart.data.cart.publicId}`)
        if (!limit.ok) throw new RpcError("RATE_LIMITED", { message: "too many quick orders" })
        const done = await addMany(context.ctx, {
          cartPublicId: cart.data.cart.publicId,
          channelId: context.ctx.channel.id,
          rows: parsed.rows,
          version: input.version,
        })
        // Shoppers must not learn that a sku exists in another channel.
        results = done.lines.map((line) =>
          line.status === "not_in_channel" ? { ...line, status: "not_found" } : line,
        )
      },
      true,
    )
    return c.json(addManyOut({ ...view, results, errors: parsed.errors }), 200)
  })
  .post("/updateLine", shopInput(shape.updateLine), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const view = await mutate(context, (cart) =>
      updateLine(context.ctx, {
        cartPublicId: cart.data.cart.publicId,
        variantPublicId: input.variant,
        lineKey: input.lineKey,
        quantity: input.quantity,
        version: input.version,
      }),
    )
    return c.json(view, 200)
  })
  .post("/removeLine", shopInput(shape.removeLine), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const view = await mutate(context, (cart) =>
      removeLine(context.ctx, {
        cartPublicId: cart.data.cart.publicId,
        variantPublicId: input.variant,
        lineKey: input.lineKey,
        version: input.version,
      }),
    )
    return c.json(view, 200)
  })
  .post("/applyCoupon", shopInput(shape.applyCoupon), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const view = await mutate(context, async (cart) => {
      // Counted on entry (atomic, parallel guesses cannot all pass); see the `coupon:` platform bucket.
      const keys = [`coupon:cart:${cart.data.cart.publicId}`, `coupon:ip:${c.get("client")}`]
      const limits = await Promise.all(keys.map((key) => context.platform.rateLimit(key)))
      if (limits.some((limit) => !limit.ok)) {
        throw new RpcError("RATE_LIMITED", { message: "too many coupon attempts" })
      }
      const code = input.code.trim().toUpperCase()
      const now = context.ctx.now
      // A coupon that has not started (or has ended) answers like an unknown one.
      const live = cart.config.promotions.get(context.ctx.channel.id) ?? []
      const oneTime = live.some((p) => p.uniqueCodes)
        ? await promotionOfCode(context.platform, code)
        : null
      const known = live.some(
        (p) =>
          (p.couponCode?.trim().toUpperCase() === code || p.id === oneTime) &&
          (p.startsAt === null || now >= p.startsAt) &&
          (p.endsAt === null || now < p.endsAt),
      )
      if (!known) throw new RpcError("INVALID_INPUT", { message: "unknown coupon" })
      const codes = cart.data.cart.couponCodes.filter((x) => x.toUpperCase() !== code)
      return updateCart(context.ctx, {
        cartPublicId: cart.data.cart.publicId,
        version: input.version ?? cart.data.cart.version,
        patch: { couponCodes: [...codes, code] },
      })
    })
    return c.json(view, 200)
  })
  .post("/removeCoupon", shopInput(shape.removeCoupon), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const view = await mutate(context, (cart) =>
      updateCart(context.ctx, {
        cartPublicId: cart.data.cart.publicId,
        version: input.version ?? cart.data.cart.version,
        patch: {
          couponCodes: cart.data.cart.couponCodes.filter(
            (x) => x.toUpperCase() !== input.code.toUpperCase(),
          ),
        },
      }),
    )
    return c.json(view, 200)
  })
  .post("/setShippingMethod", shopInput(shape.setShippingMethod), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const view = await mutate(
      context,
      async (cart) => {
        const method =
          input.method === null
            ? null
            : cart.config.shippingMethods.find(
                (m) => m.publicId === input.method && m.channelIds.includes(context.ctx.channel.id),
              )
        if (method === undefined) throw new RpcError("INVALID_INPUT", { message: "unknown method" })
        return updateCart(context.ctx, {
          cartPublicId: cart.data.cart.publicId,
          version: input.version ?? cart.data.cart.version,
          patch: { shippingMethodId: method?.id ?? null },
        })
      },
      false,
      (draft) => draft.shippingAmount == null,
    )
    return c.json(view, 200)
  })
  .post("/setAddress", shopInput(shape.setAddress), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const view = await mutate(
      context,
      async (cart) => {
        const check = await channelAddressChecker(context.ctx.platform.db, context.ctx.channel.id)
        const given = input as {
          shipping: Record<string, unknown>
          billing?: Record<string, unknown>
        }
        const shipping = check(shareTaxId(given.shipping, given.billing))
        const billing = given.billing ? check(shareTaxId(given.billing, given.shipping)) : null
        return updateCart(context.ctx, {
          cartPublicId: cart.data.cart.publicId,
          version: input.version ?? cart.data.cart.version,
          patch: {
            shippingAddress: shipping,
            billingAddress: billing,
            ...(input.email ? { email: input.email } : {}),
          },
        })
      },
      false,
      () => true,
    )
    return c.json(view, 200)
  })
