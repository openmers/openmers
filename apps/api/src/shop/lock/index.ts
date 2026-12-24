import { contract, RpcError } from "@openmers/contract"
import { isStorePass, openStoreLock } from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"

/** `/rpc/shop/lock/*`: getting into a shop that is closed to visitors. */
export const lockRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/open", shopInput(contract.shop.lock.open), async (c) => {
    const { platform, ctx } = c.var.rpc
    const limit = await platform.rateLimit(`store-lock:${ctx.channel.id}:${c.var.client}`)
    if (!limit.ok) throw new RpcError("RATE_LIMITED")
    const pass = await openStoreLock(platform.db, ctx.channel.id, c.req.valid("json").password)
    return c.json({ pass }, 200)
  })
  .post("/check", shopInput(contract.shop.lock.check), async (c) => {
    const { platform, ctx } = c.var.rpc
    return c.json(
      { ok: await isStorePass(platform.db, ctx.channel.id, c.req.valid("json").pass) },
      200,
    )
  })
