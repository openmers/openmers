import { contract, RpcError } from "@openmers/contract"
import { createSavedView, deleteSavedView, listSavedViews } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"

const list = fromContract(contract.admin.savedViews.list)
const create = fromContract(contract.admin.savedViews.create)
const remove = fromContract(contract.admin.savedViews.delete)

function ownerOf({ admin }: Pick<ApiContext, "admin">): number {
  if (!admin) throw new RpcError("UNAUTHENTICATED")
  return admin.id
}

/** Saved list views (`/rpc/admin/savedViews/*`); everyone sees and changes only their own. */
export const savedViewsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const { platform } = c.var.rpc
    const owner = { adminId: ownerOf(c.var.rpc), ...c.req.valid("json") }
    return c.json({ items: await listSavedViews(platform, owner) }, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const { platform, now } = c.var.rpc
    const input = { adminId: ownerOf(c.var.rpc), now, ...c.req.valid("json") }
    return c.json(await createSavedView(platform, input), 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const { id } = c.req.valid("json")
    await deleteSavedView(c.var.rpc.platform, { adminId: ownerOf(c.var.rpc), id })
    return c.json({ ok: true as const }, 200)
  })
