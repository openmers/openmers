import { contract } from "@openmers/contract"
import {
  checkedBlocks,
  connectWhatsapp,
  disconnectWhatsapp,
  shopLink,
  submitWhatsapp,
  whatsappStatus,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../rpc/adminRoute"
import type { RpcEnv } from "../rpc/context"
import { deliveryOf } from "./campaigns/delivery"

const shape = contract.admin.whatsapp
const connect = fromContract(shape.connect)
const submit = fromContract(shape.submit)

const ctxOf = ({ platform, now, ctx }: RpcEnv["Variables"]["rpc"]) => ({
  platform,
  now,
  channelId: ctx.channel.id,
  actor: ctx.actor,
  requestId: ctx.requestId,
})

/** The WhatsApp number of the request's sales channel (`/rpc/admin/whatsapp/*`). */
export const whatsappRoutes = new Hono<RpcEnv>()
  .post("/status", guardOf(shape.status), async (c) => {
    const { platform, now, ctx } = c.var.rpc
    return c.json(await whatsappStatus(platform, ctx.channel.id, now), 200)
  })
  .post("/connect", connect.guard, connect.input, async (c) => {
    const { platform, ctx, publicUrl, storefrontUrl } = c.var.rpc
    // The API's own address reports work on; a shop served by it answers there too.
    const home = publicUrl ?? (await shopLink(platform, { storefrontUrl }, ctx.channel.id, "/"))
    const input = { ...c.req.valid("json"), shopUrl: home?.toString() ?? null }
    return c.json(await connectWhatsapp(ctxOf(c.var.rpc), input), 200)
  })
  .post("/submit", submit.guard, submit.input, async (c) => {
    const blocks = checkedBlocks(c.req.valid("json").blocks)
    const { urls } = deliveryOf(c.var.rpc)
    return c.json(await submitWhatsapp(ctxOf(c.var.rpc), blocks, urls), 200)
  })
  .post("/disconnect", guardOf(shape.disconnect), async (c) => {
    await disconnectWhatsapp(ctxOf(c.var.rpc))
    return c.json({ ok: true as const }, 200)
  })
