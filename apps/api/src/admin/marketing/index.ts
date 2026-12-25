import { contract } from "@openmers/contract"
import {
  createMarketingCampaign,
  deleteMarketingCampaign,
  getMarketingCampaign,
  reportMarketing,
  updateMarketingCampaign,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const shape = contract.admin.marketing
const report = fromContract(shape.report)
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const remove = fromContract(shape.delete)

/** Marketing campaigns (`/rpc/admin/marketing/*`) of the request's sales channel. */
export const marketingRoutes = new Hono<RpcEnv>()
  .post("/report", report.guard, report.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    return c.json(await reportMarketing(platform, ctx.channel.id, c.req.valid("json")), 200)
  })
  .post("/get", get.guard, get.input, async (c) =>
    c.json(await getMarketingCampaign(c.var.rpc.ctx, c.req.valid("json").publicId), 200),
  )
  .post("/create", create.guard, create.input, async (c) =>
    c.json(await createMarketingCampaign(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/update", update.guard, update.input, async (c) =>
    c.json(await updateMarketingCampaign(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/delete", remove.guard, remove.input, async (c) => {
    await deleteMarketingCampaign(c.var.rpc.ctx, c.req.valid("json").publicId)
    return c.json({ ok: true as const }, 200)
  })
