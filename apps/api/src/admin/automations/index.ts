import { contract, RpcError } from "@openmers/contract"
import { listAutomations, sendAutomationTest, updateAutomation } from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { deliveryOf } from "../campaigns/delivery"

const shape = contract.admin.automations
const list = guardOf(shape.list)
const update = fromContract(shape.update)
const testSend = fromContract(shape.testSend)

/** Automatic marketing e-mails (`/rpc/admin/automations/*`) of the request's sales channel. */
export const automationsRoutes = new Hono<RpcEnv>()
  .post("/list", list, async (c) => {
    const { platform, ctx } = c.var.rpc
    return c.json({ items: await listAutomations(platform, ctx.channel.id) }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const rpc = c.var.rpc
    const { platform, now, ctx } = rpc
    const saved = await updateAutomation(
      {
        platform,
        now,
        channelId: ctx.channel.id,
        delivery: deliveryOf(rpc),
        actor: ctx.actor,
        requestId: ctx.requestId,
      },
      c.req.valid("json"),
    )
    return c.json(saved, 200)
  })
  .post("/testSend", testSend.guard, testSend.input, async (c) => {
    const rpc = c.var.rpc
    const recipient = rpc.admin?.email
    if (!recipient) throw new RpcError("FORBIDDEN")
    const input = { ...c.req.valid("json"), channelId: rpc.ctx.channel.id, recipient }
    return c.json(await sendAutomationTest(rpc.platform, input, deliveryOf(rpc)), 200)
  })
