import { contract } from "@openmers/contract"
import {
  createRedirect,
  deleteRedirect,
  importRedirects,
  listRedirects,
  normalizePath,
  updateRedirect,
  whatShows,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess, redirectKey } from "../accessScope"

const list = fromContract(contract.admin.redirects.list)
const check = fromContract(contract.admin.redirects.check)
const create = fromContract(contract.admin.redirects.create)
const update = fromContract(contract.admin.redirects.update)
const remove = fromContract(contract.admin.redirects.delete)
const importRows = fromContract(contract.admin.redirects.import)

/** Admin redirects (`/rpc/admin/redirects/*`): thin handlers over `core`, scoped to the current channel. */
export const redirectsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json(await listRedirects(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/check", check.guard, check.input, async (c) => {
    const path = normalizePath(c.req.valid("json").path)
    return c.json({ shows: await whatShows(c.var.rpc.ctx, path) }, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const created = await createRedirect(c.var.rpc.ctx, {
      ...c.req.valid("json"),
      source: "manual",
    })
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.redirects.update,
      "redirects",
      redirectKey(c.var.rpc.ctx.channel.id, input.fromPath),
    )
    const updated = await updateRedirect(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const { fromPath } = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.redirects.delete,
      "redirects",
      redirectKey(c.var.rpc.ctx.channel.id, fromPath),
    )
    const deleted = await deleteRedirect(c.var.rpc.ctx, { fromPath })
    return c.json({ ok: true as const, ...deleted }, 200)
  })
  .post("/import", importRows.guard, importRows.input, async (c) =>
    c.json(await importRedirects(c.var.rpc.ctx, c.req.valid("json").items), 200),
  )
