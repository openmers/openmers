import { contract } from "@openmers/contract"
import { connectTelegram, disconnectTelegram, shopLink, telegramStatus } from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../rpc/adminRoute"
import type { RpcEnv } from "../rpc/context"

const shape = contract.admin.telegram
const connect = fromContract(shape.connect)

const ctxOf = ({ platform, now, ctx }: RpcEnv["Variables"]["rpc"]) => ({
  platform,
  now,
  channelId: ctx.channel.id,
  actor: ctx.actor,
  requestId: ctx.requestId,
})

/** The Telegram bot of the request's sales channel (`/rpc/admin/telegram/*`). */
export const telegramRoutes = new Hono<RpcEnv>()
  .post("/status", guardOf(shape.status), async (c) => {
    const { platform, now, ctx } = c.var.rpc
    return c.json(await telegramStatus(platform, ctx.channel.id, now), 200)
  })
  .post("/connect", connect.guard, connect.input, async (c) => {
    const { platform, ctx, publicUrl, storefrontUrl } = c.var.rpc
    // The API's own address reports work on; a shop served by it answers there too.
    const home = publicUrl ?? (await shopLink(platform, { storefrontUrl }, ctx.channel.id, "/"))
    const input = { ...c.req.valid("json"), shopUrl: home?.toString() ?? null }
    return c.json(await connectTelegram(ctxOf(c.var.rpc), input), 200)
  })
  .post("/disconnect", guardOf(shape.disconnect), async (c) => {
    await disconnectTelegram(ctxOf(c.var.rpc))
    return c.json({ ok: true as const }, 200)
  })
