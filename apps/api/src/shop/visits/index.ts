import { contract } from "@openmers/contract"
import { recordVisit } from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"

/** Page counter of the shop (`/rpc/shop/visits/*`); always `ok`, a missed count is not an error. */
export const visitsRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/record", shopInput(contract.shop.visits.record), async (c) => {
    const { platform, ctx } = c.var.rpc
    const input = c.req.valid("json")
    await recordVisit(platform, { ...input, channel: ctx.channel, client: c.var.client }, ctx.now)
    return c.json({ ok: true as const }, 200)
  })
