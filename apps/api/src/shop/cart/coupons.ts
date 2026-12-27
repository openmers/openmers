import { contract, RpcError } from "@openmers/contract"
import { promotionOfCode, updateCart } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"
import type { LoadedCart } from "./current"
import { mutate } from "./mutate"

const shape = contract.shop.cart

/** Coupon codes of the caller's cart, mounted under `/rpc/shop/cart`. */
export const couponRoutes = new Hono<RpcEnv>()
  .post("/applyCoupon", shopInput(shape.applyCoupon), async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const apply = async (cart: LoadedCart) => {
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
    }
    const view = await mutate(context, apply, input.create)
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
