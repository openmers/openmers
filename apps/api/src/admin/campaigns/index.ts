import { contract } from "@openmers/contract"
import {
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  getCampaign,
  listCampaigns,
  previewCampaignRecipients,
  queueCampaign,
  updateCampaign,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const shape = contract.admin.campaigns
const list = fromContract(shape.list)
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const remove = fromContract(shape.delete)
const queue = fromContract(shape.queue)
const duplicate = fromContract(shape.duplicate)
const preview = fromContract(shape.preview)

/** Admin marketing e-mail campaigns (`/rpc/admin/campaigns/*`): draft CRUD and queueing. */
export const campaignsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json({ items: await listCampaigns(c.var.rpc.platform, c.req.valid("json")) }, 200),
  )
  .post("/get", get.guard, get.input, async (c) =>
    c.json(await getCampaign(c.var.rpc.platform, c.req.valid("json").publicId), 200),
  )
  .post("/create", create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    return c.json(await createCampaign(c.var.rpc.platform, { ...input, now: c.var.rpc.now }), 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const { publicId, ...patch } = c.req.valid("json")
    return c.json(
      await updateCampaign(c.var.rpc.platform, publicId, { ...patch, now: c.var.rpc.now }),
      200,
    )
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    await deleteCampaign(c.var.rpc.platform, c.req.valid("json").publicId)
    return c.json({ ok: true as const }, 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) =>
    c.json(
      await duplicateCampaign(c.var.rpc.platform, c.req.valid("json").publicId, c.var.rpc.now),
      200,
    ),
  )
  .post("/queue", queue.guard, queue.input, async (c) =>
    c.json(
      await queueCampaign(c.var.rpc.platform, c.req.valid("json").publicId, c.var.rpc.now),
      200,
    ),
  )
  .post("/preview", preview.guard, preview.input, async (c) =>
    c.json(await previewCampaignRecipients(c.var.rpc.platform, c.req.valid("json").publicId), 200),
  )
