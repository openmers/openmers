import { contract, RpcError } from "@openmers/contract"
import {
  currentSender,
  getStaffEmails,
  getTemplate,
  listNotifications,
  loadMailService,
  mailServiceSummary,
  renderPreview,
  resetTemplate,
  saveTemplate,
  sendTest,
  setStaffEmails,
  setTypeEnabled,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { auditActorOf } from "../auditActor"
import { smsReady } from "../storeApps/sms"
import { mailServiceRoutes } from "./service"

const get = fromContract(contract.admin.notifications.templates.get)
const save = fromContract(contract.admin.notifications.templates.save)
const reset = fromContract(contract.admin.notifications.templates.reset)
const preview = fromContract(contract.admin.notifications.preview)
const testSend = fromContract(contract.admin.notifications.testSend)
const update = fromContract(contract.admin.notifications.settings.update)
const staff = fromContract(contract.admin.notifications.settings.staff)

/** The request channel and admin actor; every handler only adds its input. */
function scope(context: ApiContext) {
  return {
    platform: context.platform,
    channelId: context.ctx.channel.id,
    now: context.now,
    actor: context.ctx.actor,
    requestId: context.ctx.requestId,
  }
}

async function serviceView({ platform }: ApiContext) {
  const { active, tried } = await loadMailService(platform.db)
  return {
    active: active && mailServiceSummary(active),
    tried: tried && mailServiceSummary(tried),
  }
}

/** Admin notifications (`/rpc/admin/notifications/*`): templates and per-type settings over `core`. */
export const notificationsRoutes = new Hono<RpcEnv>()
  .route("/service", mailServiceRoutes)
  .post("/list", guardOf(contract.admin.notifications.list), async (c) => {
    const sender = await currentSender(c.var.rpc.platform, c.var.rpc.notify)
    return c.json(
      {
        ...(await listNotifications(c.var.rpc.platform, c.var.rpc.ctx.channel.id, Boolean(sender))),
        sender: sender?.from ?? null,
        staffEmails: await getStaffEmails(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id),
        smsConfigured: await smsReady(c.var.rpc),
        service: await serviceView(c.var.rpc),
      },
      200,
    )
  })
  .post("/templates/get", get.guard, get.input, async (c) => {
    const input = c.req.valid("json")
    return c.json(
      await getTemplate(c.var.rpc.platform, {
        type: input.type,
        lang: input.lang,
        channelId: c.var.rpc.ctx.channel.id,
      }),
      200,
    )
  })
  .post("/templates/save", save.guard, save.input, async (c) => {
    await saveTemplate(scope(c.var.rpc), c.req.valid("json"))
    return c.json({ ok: true as const }, 200)
  })
  .post("/templates/reset", reset.guard, reset.input, async (c) => {
    await resetTemplate(scope(c.var.rpc), c.req.valid("json"))
    return c.json({ ok: true as const }, 200)
  })
  .post("/preview", preview.guard, preview.input, async (c) => {
    const rendered = await renderPreview(c.var.rpc.platform, {
      ...c.req.valid("json"),
      channelId: c.var.rpc.ctx.channel.id,
    })
    return c.json({ subject: rendered.subject, html: rendered.html }, 200)
  })
  .post("/testSend", testSend.guard, testSend.input, async (c) => {
    const recipient = c.var.rpc.admin?.email
    if (!recipient) throw new RpcError("FORBIDDEN")
    return c.json(
      await sendTest(
        c.var.rpc.platform,
        { ...c.req.valid("json"), channelId: c.var.rpc.ctx.channel.id },
        { ...(await currentSender(c.var.rpc.platform, c.var.rpc.notify)), recipient },
      ),
      200,
    )
  })
  .post("/settings/staff", staff.guard, staff.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const { emails } = c.req.valid("json")
    const actor = auditActorOf(ctx.actor)
    return c.json(
      { emails: await setStaffEmails(platform, ctx.channel.id, emails, now, actor) },
      200,
    )
  })
  .post("/settings/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await setTypeEnabled(scope(c.var.rpc), input)
    return c.json({ enabled: input.enabled }, 200)
  })
