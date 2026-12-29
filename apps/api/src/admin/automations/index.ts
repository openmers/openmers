import { contract, RpcError } from "@openmers/contract"
import {
  AUTOMATION_DAYS,
  type AutomationCtx,
  automationTemplates,
  createAutomation,
  deleteAutomation,
  duplicateAutomation,
  getAutomation,
  listAutomations,
  renderMessage,
  sendAutomationTest,
  updateAutomation,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { deliveryOf } from "../campaigns/delivery"

const shape = contract.admin.automations
const list = fromContract(shape.list)
const get = fromContract(shape.get)
const templates = fromContract(shape.templates)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const duplicate = fromContract(shape.duplicate)
const remove = fromContract(shape.delete)
const render = fromContract(shape.render)
const testSend = fromContract(shape.testSend)

const ctxOf = (rpc: RpcEnv["Variables"]["rpc"]): AutomationCtx => ({
  platform: rpc.platform,
  now: rpc.now,
  channelId: rpc.ctx.channel.id,
  delivery: deliveryOf(rpc),
  actor: rpc.ctx.actor,
  requestId: rpc.ctx.requestId,
})

/** Marketing automations (`/rpc/admin/automations/*`) of the request's sales channel. */
export const automationsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const { days = AUTOMATION_DAYS } = c.req.valid("json")
    return c.json({ items: await listAutomations(platform, ctx.channel.id, { days, now }) }, 200)
  })
  .post("/get", get.guard, get.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const { id, days = AUTOMATION_DAYS } = c.req.valid("json")
    return c.json(await getAutomation(platform, ctx.channel.id, id, { days, now }), 200)
  })
  .post("/templates", templates.guard, templates.input, (c) => {
    const { defaultLang } = c.var.rpc.ctx.channel
    const { lang = defaultLang } = c.req.valid("json")
    return c.json({ items: automationTemplates(lang, defaultLang) }, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const { template: key, ...given } = c.req.valid("json")
    const { defaultLang } = c.var.rpc.ctx.channel
    const template = automationTemplates(defaultLang, defaultLang).find((one) => one.key === key)
    if (key !== undefined && !template)
      throw new RpcError("BAD_REQUEST", { message: `there is no template "${key}"` })
    const { name, trigger, messages } = { ...template, ...given }
    if (!name || !trigger || !messages)
      throw new RpcError("BAD_REQUEST", {
        message: "give a template, or a name, a trigger and messages",
      })
    const input = { name, trigger, messages, group: given.group }
    return c.json(await createAutomation(ctxOf(c.var.rpc), input), 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const { id, ...patch } = c.req.valid("json")
    return c.json(await updateAutomation(ctxOf(c.var.rpc), id, patch), 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) =>
    c.json(await duplicateAutomation(ctxOf(c.var.rpc), c.req.valid("json").id), 200),
  )
  .post("/delete", remove.guard, remove.input, async (c) => {
    await deleteAutomation(ctxOf(c.var.rpc), c.req.valid("json").id)
    return c.json({ ok: true as const }, 200)
  })
  .post("/render", render.guard, render.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    const { blocks } = c.req.valid("json")
    const { urls } = deliveryOf(c.var.rpc)
    return c.json({ html: await renderMessage(platform, ctx.channel.id, blocks, urls) }, 200)
  })
  .post("/testSend", testSend.guard, testSend.input, async (c) => {
    const recipient = c.var.rpc.admin?.email
    if (!recipient) throw new RpcError("FORBIDDEN")
    const input = { ...c.req.valid("json"), recipient }
    return c.json(await sendAutomationTest(ctxOf(c.var.rpc), input), 200)
  })
