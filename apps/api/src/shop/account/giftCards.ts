import { contract, RpcError } from "@openmers/contract"
import { redeemGiftCard } from "@openmers/core"
import { Hono } from "hono"
import { clientOf } from "../../middleware/rateLimit"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"
import { requireCustomer } from "./requireCustomer"

const shape = contract.shop.account.giftCards

/** The session customer redeems a gift card (`/rpc/shop/account/giftCards/redeem`). */
export const giftCardsRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/redeem", shopInput(shape.redeem), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const ip = clientOf((name) => context.reqHeaders.get(name) ?? undefined, undefined)
    const keys = [`giftCardRedeem:customer:${customer.id}`, `giftCardRedeem:ip:${ip}`]
    // Counted on entry by the atomic limiter so parallel guesses cannot all pass one check;
    // successful redeems count too.
    const limits = await Promise.all(keys.map((key) => context.platform.rateLimit(key)))
    if (limits.some((limit) => !limit.ok)) {
      throw new RpcError("RATE_LIMITED", { message: "too many gift card attempts" })
    }
    const result = await redeemGiftCard(context.platform, {
      customerId: customer.id,
      code: c.req.valid("json").code,
      channelId: context.ctx.channel.id,
      now: context.ctx.now,
    })
    return c.json({ balance: result.balance, currency: result.currency }, 200)
  })
