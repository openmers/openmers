import { contract } from "@openmers/contract"
import {
  type CtxActor,
  getBlogCommentsSettings,
  listBlogComments,
  moderateBlogComment,
  setBlogCommentsSettings,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { seesContacts, withContacts } from "../contactPrivacy"

const settingsGet = guardOf(contract.admin.blogComments.settings.get)
const settingsUpdate = fromContract(contract.admin.blogComments.settings.update)
const list = fromContract(contract.admin.blogComments.list)
const moderate = fromContract(contract.admin.blogComments.moderate)

function auditActorOf(actor: CtxActor) {
  return actor.type === "admin" || actor.type === "app" || actor.type === "apiKey"
    ? { type: actor.type, id: actor.id }
    : { type: "system" as const }
}

/** Admin blog comments (`/rpc/admin/blogComments/*`), scoped to the current channel. */
export const blogCommentsRoutes = new Hono<RpcEnv>()
  .post("/settings/get", settingsGet, async (c) =>
    c.json(await getBlogCommentsSettings(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/settings/update", settingsUpdate.guard, settingsUpdate.input, async (c) => {
    const rpc = c.var.rpc
    return c.json(
      await setBlogCommentsSettings(
        rpc.platform,
        rpc.ctx.channel.id,
        c.req.valid("json"),
        rpc.now,
        auditActorOf(rpc.ctx.actor),
      ),
      200,
    )
  })
  .post("/list", list.guard, list.input, async (c) => {
    const rpc = c.var.rpc
    const input = c.req.valid("json")
    const page = await listBlogComments(rpc.platform, {
      channelId: rpc.ctx.channel.id,
      status: input.status,
      postId: input.postId,
      q: input.q,
      searchEmail: seesContacts(rpc),
      cursor: input.cursor,
      limit: input.limit,
    })
    const items = page.items.map((row) => ({
      ...row,
      authorEmail: withContacts(rpc, { email: row.authorEmail }).email,
    }))
    return c.json({ ...page, items }, 200)
  })
  .post("/moderate", moderate.guard, moderate.input, async (c) => {
    const rpc = c.var.rpc
    const input = c.req.valid("json")
    return c.json(
      await moderateBlogComment(rpc.platform, {
        channelId: rpc.ctx.channel.id,
        commentId: input.id,
        status: input.status,
        actor: auditActorOf(rpc.ctx.actor),
        now: rpc.now,
        requestId: rpc.requestId,
      }),
      200,
    )
  })
