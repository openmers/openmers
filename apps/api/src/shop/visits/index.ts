import { contract } from "@openmers/contract"
import { recordProductView, recordVisit, resolveMarketingLink } from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"

/** Page counter of the shop (`/rpc/shop/visits/*`); always `ok`, a missed count is not an error. */
export const visitsRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/record", shopInput(contract.shop.visits.record), async (c) => {
    const { platform, ctx } = c.var.rpc
    const { item, ...input } = c.req.valid("json")
    const { customer } = c.var.rpc
    await Promise.all([
      recordVisit(platform, { ...input, channel: ctx.channel, client: c.var.client }, ctx.now),
      item && customer
        ? recordProductView(
            platform,
            { customerId: customer.id, channelId: ctx.channel.id, item },
            ctx.now,
          )
        : undefined,
    ])
    return c.json({ ok: true as const }, 200)
  })
  .post("/link", shopInput(contract.shop.visits.link), async (c) => {
    const { platform, ctx } = c.var.rpc
    const { code } = c.req.valid("json")
    return c.json({ to: await resolveMarketingLink(platform.db, ctx.channel.id, code) }, 200)
  })
