import { contract, RpcError } from "@openmers/contract"
import {
  addLine,
  addMany,
  getCheckoutOptions,
  parseQuickOrderCsv,
  removeLine,
  updateCart,
  updateLine,
} from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { channelAddressChecker, shareTaxId } from "./checkoutAddress"
import { couponRoutes } from "./coupons"
import { currentCart, followMarketCurrency } from "./current"
import { type Context, mutate, viewOut } from "./mutate"
import { choosePickup, pickupPlaces } from "./pickup"
import { cartView } from "./view"

const shape = contract.shop.cart
const addManyOut = shopOutput(shape.addMany)

const maxQuantity = async ({ ctx }: Context) =>
  (await getCheckoutOptions(ctx.platform.db, ctx.channel.id)).maxQuantity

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
      async (cart) =>
        addLine(context.ctx, {
          max: await maxQuantity(context),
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
          max: await maxQuantity(context),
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
    const view = await mutate(context, async (cart) =>
      updateLine(context.ctx, {
        max: await maxQuantity(context),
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
  .route("/", couponRoutes)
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
  .post("/setTip", shopInput(shape.setTip), async (c) => {
    const context = c.var.rpc
    const { tip, version } = c.req.valid("json")
    const { platform, channel } = context.ctx
    if (tip && !(await getCheckoutOptions(platform.db, channel.id)).tipping) {
      throw new RpcError("INVALID_INPUT", { message: "this shop takes no tips" })
    }
    const view = await mutate(
      context,
      ({ data: { cart } }) =>
        updateCart(context.ctx, {
          cartPublicId: cart.publicId,
          version: version ?? cart.version,
          patch: { tip: tip && "amount" in tip ? { ...tip, currency: cart.currency } : tip },
        }),
      false,
      () => true,
    )
    return c.json(view, 200)
  })
  .post("/setPickup", shopInput(shape.setPickup), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const view = await mutate(
      context,
      (cart) => choosePickup(context, cart, input),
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
        // an address after a pickup place means the order is sent, so the method is chosen again
        const places = await pickupPlaces(context, cart, context.ctx.channel.id)
        const collected = places.some(({ place }) => place.chosen)
        const billing = given.billing ? check(shareTaxId(given.billing, given.shipping)) : null
        return updateCart(context.ctx, {
          cartPublicId: cart.data.cart.publicId,
          version: input.version ?? cart.data.cart.version,
          patch: {
            shippingAddress: shipping,
            billingAddress: billing,
            ...(input.email ? { email: input.email } : {}),
            ...(collected ? { shippingMethodId: null } : {}),
          },
        })
      },
      false,
      () => true,
    )
    return c.json(view, 200)
  })
