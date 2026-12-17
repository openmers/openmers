import { contract, RpcError } from "@openmers/contract"
import { GiftCardError, redeemGiftCard } from "@openmers/core"
import { Hono } from "hono"
import { clientOf } from "../../middleware/rateLimit"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"
import { giftCardRedeemAllowed, recordGiftCardRedeemFailure } from "./giftCardLimit"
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
    if (!(await giftCardRedeemAllowed(context.platform, keys, context.ctx.now))) {
      throw new RpcError("RATE_LIMITED", { message: "too many gift card attempts" })
    }
    let result: Awaited<ReturnType<typeof redeemGiftCard>>
    try {
      result = await redeemGiftCard(context.platform, {
        customerId: customer.id,
        code: c.req.valid("json").code,
        channelId: context.ctx.channel.id,
        now: context.ctx.now,
      })
    } catch (error) {
      if (error instanceof GiftCardError && error.code === "INVALID_INPUT") {
        await recordGiftCardRedeemFailure(context.platform, keys, context.ctx.now)
      }
      throw error
    }
    return c.json({ balance: result.balance, currency: result.currency }, 200)
  })
