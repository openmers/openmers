import { contract, RpcError } from "@openmers/contract"
import {
  createPostTag,
  deletePostTag,
  getPostTag,
  listPostTags,
  updatePostTag,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertGlobalAccess } from "../globalAccess"

const list = fromContract(contract.admin.postTags.list)
const get = fromContract(contract.admin.postTags.get)
const create = fromContract(contract.admin.postTags.create)
const update = fromContract(contract.admin.postTags.update)
const remove = fromContract(contract.admin.postTags.delete)

/** Admin blog tags (`/rpc/admin/postTags/*`): global tags, thin handlers over `core`. */
export const postTagsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json(await listPostTags(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/get", get.guard, get.input, async (c) => {
    const tag = await getPostTag(c.var.rpc.ctx, c.req.valid("json").publicId)
    if (!tag) throw new RpcError("NOT_FOUND", { message: "tag not found" })
    return c.json(tag, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const created = await createPostTag(c.var.rpc.ctx, c.req.valid("json"))
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    // Tags are shared by every channel, so a channel-bound editor must not rename or delete them.
    assertGlobalAccess(c.var.rpc, contract.admin.postTags.update)
    const updated = await updatePostTag(c.var.rpc.ctx, c.req.valid("json"))
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    assertGlobalAccess(c.var.rpc, contract.admin.postTags.delete)
    const deleted = await deletePostTag(c.var.rpc.ctx, c.req.valid("json"))
    return c.json({ ok: true as const, ...deleted }, 200)
  })
