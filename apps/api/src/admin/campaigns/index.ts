import { contract, RpcError } from "@openmers/contract"
import {
  type CampaignRecipientPreview,
  createCampaign,
  type DeliveryOptions,
  deleteCampaign,
  duplicateCampaign,
  getCampaign,
  listCampaigns,
  maskEmail,
  previewAudience,
  previewCampaignRecipients,
  queueCampaign,
  renderCampaignBody,
  sendCampaignTest,
  stopCampaign,
  updateCampaign,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { seesContacts } from "../contactPrivacy"

const shape = contract.admin.campaigns
const list = fromContract(shape.list)
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const remove = fromContract(shape.delete)
const queue = fromContract(shape.queue)
const stop = fromContract(shape.stop)
const duplicate = fromContract(shape.duplicate)
const preview = fromContract(shape.preview)
const audience = fromContract(shape.audience)
const render = fromContract(shape.render)
const testSend = fromContract(shape.testSend)

const refOf = (rpc: ApiContext, publicId: string) => ({ channelId: rpc.ctx.channel.id, publicId })
const auditOf = ({ ctx }: ApiContext) => ({ actor: ctx.actor, requestId: ctx.requestId })
const deliveryOf = (rpc: ApiContext): DeliveryOptions => ({
  email: rpc.notify?.email,
  from: rpc.notify?.from,
  unsubscribe: rpc.unsubscribeSigner,
  urls: { publicUrl: rpc.publicUrl, storefrontUrl: rpc.storefrontUrl },
})

const shown = (rpc: ApiContext, found: CampaignRecipientPreview) => ({
  count: found.count,
  sample: seesContacts(rpc) ? found.sample : found.sample.map(maskEmail),
})

/** Admin marketing e-mail campaigns (`/rpc/admin/campaigns/*`) of the request's sales channel. */
export const campaignsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    const input = { ...c.req.valid("json"), channelId: ctx.channel.id }
    return c.json({ items: await listCampaigns(platform, input) }, 200)
  })
  .post("/get", get.guard, get.input, async (c) => {
    const rpc = c.var.rpc
    return c.json(await getCampaign(rpc.platform, refOf(rpc, c.req.valid("json").publicId)), 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const input = { ...c.req.valid("json"), channelId: ctx.channel.id, now }
    return c.json(await createCampaign(platform, input), 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const rpc = c.var.rpc
    const { publicId, ...patch } = c.req.valid("json")
    const input = { ...patch, now: rpc.now }
    return c.json(await updateCampaign(rpc.platform, refOf(rpc, publicId), input), 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const rpc = c.var.rpc
    const audit = { ...auditOf(rpc), now: rpc.now }
    await deleteCampaign(rpc.platform, refOf(rpc, c.req.valid("json").publicId), audit)
    return c.json({ ok: true as const }, 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) => {
    const rpc = c.var.rpc
    const ref = refOf(rpc, c.req.valid("json").publicId)
    return c.json(await duplicateCampaign(rpc.platform, ref, rpc.now), 200)
  })
  .post("/queue", queue.guard, queue.input, async (c) => {
    const rpc = c.var.rpc
    const { publicId, at } = c.req.valid("json")
    const ref = refOf(rpc, publicId)
    return c.json(
      await queueCampaign(rpc.platform, ref, rpc.now, deliveryOf(rpc), auditOf(rpc), at),
      200,
    )
  })
  .post("/stop", stop.guard, stop.input, async (c) => {
    const rpc = c.var.rpc
    const ref = refOf(rpc, c.req.valid("json").publicId)
    return c.json(await stopCampaign(rpc.platform, ref, rpc.now, auditOf(rpc)), 200)
  })
  .post("/testSend", testSend.guard, testSend.input, async (c) => {
    const rpc = c.var.rpc
    const recipient = rpc.admin?.email
    if (!recipient) throw new RpcError("FORBIDDEN")
    const ref = refOf(rpc, c.req.valid("json").publicId)
    return c.json(await sendCampaignTest(rpc.platform, ref, recipient, deliveryOf(rpc)), 200)
  })
  .post("/preview", preview.guard, preview.input, async (c) => {
    const rpc = c.var.rpc
    const ref = refOf(rpc, c.req.valid("json").publicId)
    return c.json(shown(rpc, await previewCampaignRecipients(rpc.platform, ref, rpc.now)), 200)
  })
  .post("/audience", audience.guard, audience.input, async (c) => {
    const rpc = c.var.rpc
    const input = { ...c.req.valid("json"), channelId: rpc.ctx.channel.id, now: rpc.now }
    return c.json(shown(rpc, await previewAudience(rpc.platform, input)), 200)
  })
  .post("/render", render.guard, render.input, async (c) => {
    const rpc = c.var.rpc
    const { body } = c.req.valid("json")
    const { urls } = deliveryOf(rpc)
    return c.json(
      { html: await renderCampaignBody(rpc.platform, rpc.ctx.channel.id, body, urls) },
      200,
    )
  })
