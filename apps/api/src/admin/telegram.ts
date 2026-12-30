import { contract } from "@openmers/contract"
import {
  connectTelegram,
  disconnectTelegram,
  removeTelegramChat,
  shopLink,
  telegramStatus,
  testTelegram,
  updateTelegram,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../rpc/adminRoute"
import type { RpcEnv } from "../rpc/context"

const shape = contract.admin.telegram
const connect = fromContract(shape.connect)
const update = fromContract(shape.update)
const sendTest = fromContract(shape.sendTest)
const removeChat = fromContract(shape.removeChat)

const ctxOf = ({ platform, now, ctx }: RpcEnv["Variables"]["rpc"]) => ({
  platform,
  now,
  channelId: ctx.channel.id,
  actor: ctx.actor,
  requestId: ctx.requestId,
})

/** Where Telegram reports to: the API's own address, or the shop's when it answers there too. */
async function shopUrlOf({ platform, ctx, publicUrl, storefrontUrl }: RpcEnv["Variables"]["rpc"]) {
  const home = publicUrl ?? (await shopLink(platform, { storefrontUrl }, ctx.channel.id, "/"))
  return home?.toString() ?? null
}

/** The Telegram bot of the request's sales channel (`/rpc/admin/telegram/*`). */
export const telegramRoutes = new Hono<RpcEnv>()
  .post("/status", guardOf(shape.status), async (c) => {
    const { platform, now, ctx } = c.var.rpc
    return c.json(await telegramStatus(platform, ctx.channel.id, now), 200)
  })
  .post("/connect", connect.guard, connect.input, async (c) => {
    const input = { ...c.req.valid("json"), shopUrl: await shopUrlOf(c.var.rpc) }
    return c.json(await connectTelegram(ctxOf(c.var.rpc), input), 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const input = { ...c.req.valid("json"), shopUrl: await shopUrlOf(c.var.rpc) }
    return c.json(await updateTelegram(ctxOf(c.var.rpc), input), 200)
  })
  .post("/sendTest", sendTest.guard, sendTest.input, async (c) => {
    await testTelegram(ctxOf(c.var.rpc), c.req.valid("json"))
    return c.json({ ok: true as const }, 200)
  })
  .post("/removeChat", removeChat.guard, removeChat.input, async (c) => {
    await removeTelegramChat(ctxOf(c.var.rpc), c.req.valid("json").id)
    return c.json({ ok: true as const }, 200)
  })
  .post("/disconnect", guardOf(shape.disconnect), async (c) => {
    await disconnectTelegram(ctxOf(c.var.rpc))
    return c.json({ ok: true as const }, 200)
  })
