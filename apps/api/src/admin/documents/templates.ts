import { contract } from "@openmers/contract"
import {
  createDocumentTemplate,
  deleteDocumentTemplate,
  getDocumentTemplate,
  listDocumentTemplates,
  loadStoreBrand,
  previewDocument,
  saveDocumentTemplate,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const shape = contract.admin.documents.templates
const list = fromContract(shape.list)
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const remove = fromContract(shape.delete)
const preview = fromContract(shape.preview)

/** Printed documents the channel changed or added (`/rpc/admin/documents/templates/*`). */
export const documentTemplateRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json({ items: await listDocumentTemplates(c.var.rpc.ctx) }, 200),
  )
  .post("/get", get.guard, get.input, async (c) =>
    c.json(await getDocumentTemplate(c.var.rpc.ctx, c.req.valid("json").id), 200),
  )
  .post("/create", create.guard, create.input, async (c) =>
    c.json(await createDocumentTemplate(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/update", update.guard, update.input, async (c) => {
    const { id, ...content } = c.req.valid("json")
    return c.json(await saveDocumentTemplate(c.var.rpc.ctx, id, content), 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    await deleteDocumentTemplate(c.var.rpc.ctx, c.req.valid("json").id)
    return c.json({ ok: true as const }, 200)
  })
  .post("/preview", preview.guard, preview.input, async (c) => {
    const { ctx, platform } = c.var.rpc
    const shop = {
      channelName: ctx.channel.statementName ?? ctx.channel.code,
      store: await loadStoreBrand(platform, ctx.channel.id),
    }
    return c.json({ html: previewDocument(ctx, shop, c.req.valid("json")) }, 200)
  })
