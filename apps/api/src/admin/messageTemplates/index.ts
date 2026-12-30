import { contract } from "@openmers/contract"
import {
  checkedBlocks,
  createMessageTemplate,
  deleteMessageTemplate,
  duplicateMessageTemplate,
  getMessageTemplate,
  hasWhatsappConnection,
  listMessageTemplates,
  type MessageTemplatesCtx,
  previewSms,
  previewWhatsapp,
  renderMail,
  updateMessageTemplate,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { deliveryOf } from "../campaigns/delivery"
import { readySmsApp } from "../storeApps/sms"

const shape = contract.admin.messageTemplates
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const duplicate = fromContract(shape.duplicate)
const remove = fromContract(shape.delete)
const render = fromContract(shape.render)

const ctxOf = ({ platform, now, ctx }: RpcEnv["Variables"]["rpc"]): MessageTemplatesCtx => ({
  platform,
  now,
  channelId: ctx.channel.id,
  actor: ctx.actor,
  requestId: ctx.requestId,
})

/** Messages the shop keeps to start from (`/rpc/admin/messageTemplates/*`). */
export const messageTemplatesRoutes = new Hono<RpcEnv>()
  .post("/list", guardOf(shape.list), async (c) => {
    const { platform, ctx } = c.var.rpc
    const [items, whatsapp, smsApp] = await Promise.all([
      listMessageTemplates(platform, ctx.channel.id),
      hasWhatsappConnection(platform, ctx.channel.id),
      readySmsApp(platform),
    ])
    return c.json({ items, whatsapp, sms: smsApp !== null }, 200)
  })
  .post("/get", get.guard, get.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    const { id } = c.req.valid("json")
    return c.json(await getMessageTemplate(platform, ctx.channel.id, id), 200)
  })
  .post("/create", create.guard, create.input, async (c) =>
    c.json(await createMessageTemplate(ctxOf(c.var.rpc), c.req.valid("json")), 200),
  )
  .post("/update", update.guard, update.input, async (c) => {
    const { id, ...patch } = c.req.valid("json")
    return c.json(await updateMessageTemplate(ctxOf(c.var.rpc), id, patch), 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) => {
    const { defaultLang } = c.var.rpc.ctx.channel
    const { id } = c.req.valid("json")
    return c.json(await duplicateMessageTemplate(ctxOf(c.var.rpc), id, defaultLang), 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    await deleteMessageTemplate(ctxOf(c.var.rpc), c.req.valid("json").id)
    return c.json({ ok: true as const }, 200)
  })
  .post("/render", render.guard, render.input, async (c) => {
    const { platform, now, ctx } = c.var.rpc
    const { channel } = c.req.valid("json")
    const blocks = checkedBlocks(c.req.valid("json").blocks)
    const delivery = deliveryOf(c.var.rpc)
    const { urls } = delivery
    const { id } = ctx.channel
    const none = { html: "", chat: null, sms: null }
    if (channel === "whatsapp") {
      const chat = await previewWhatsapp(platform, id, blocks, urls, now)
      return c.json({ ...none, chat }, 200)
    }
    if (channel === "sms")
      return c.json({ ...none, sms: await previewSms(platform, id, blocks, delivery) }, 200)
    return c.json({ ...none, html: await renderMail(platform, id, blocks, urls) }, 200)
  })
