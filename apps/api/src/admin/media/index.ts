import { contract, RpcError } from "@openmers/contract"
import {
  ADMIN_UPLOADS,
  confirmUpload,
  createUpload,
  deleteMedia,
  listMedia,
  mediaFolders,
  mediaUsage,
  PRIVATE_ADMIN_UPLOADS,
  replaceMedia,
  updateMedia,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess } from "../accessScope"
import { auditActorOf } from "../auditActor"

const create = fromContract(contract.admin.media.create)
const confirm = fromContract(contract.admin.media.confirm)
const list = fromContract(contract.admin.media.list)
const folders = fromContract(contract.admin.media.folders)
const usage = fromContract(contract.admin.media.usage)
const update = fromContract(contract.admin.media.update)
const replace = fromContract(contract.admin.media.replace)
const remove = fromContract(contract.admin.media.delete)

/** Admin media (`/rpc/admin/media/*`): thin handlers over `core`. */
export const mediaRoutes = new Hono<RpcEnv>()
  .post("/create", create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    return c.json(
      await createUpload(c.var.rpc.ctx, {
        mime: input.mime,
        bytes: input.bytes,
        fileName: input.fileName,
        policy: input.bucket === "private" ? PRIVATE_ADMIN_UPLOADS : ADMIN_UPLOADS,
        bucket: input.bucket,
        prefix: "media",
      }),
      200,
    )
  })
  .post("/confirm", confirm.guard, confirm.input, async (c) => {
    const r = await confirmUpload(c.var.rpc.ctx, {
      id: c.req.valid("json").id,
      policy: ADMIN_UPLOADS,
      privatePolicy: PRIVATE_ADMIN_UPLOADS,
    })
    return c.json(
      { id: r.id, status: r.status, width: r.width, height: r.height, reason: r.reason ?? null },
      200,
    )
  })
  .post("/list", list.guard, list.input, async (c) => {
    const input = c.req.valid("json")
    // Number() alone would accept " " or "1e3"; the cursor is a plain decimal id.
    const cursor = input.cursor === undefined ? undefined : Number(input.cursor)
    if (
      cursor !== undefined &&
      (!/^\d+$/.test(input.cursor ?? "") || !Number.isSafeInteger(cursor))
    ) {
      throw new RpcError("INVALID_INPUT", { message: "invalid cursor" })
    }
    const page = await listMedia(c.var.rpc.ctx, {
      cursor,
      limit: input.limit,
      mime: input.mime,
      q: input.q,
      folder: input.folder,
    })
    return c.json(
      {
        items: page.items,
        nextCursor: page.nextCursor === null ? null : String(page.nextCursor),
      },
      200,
    )
  })
  .post("/folders", folders.guard, folders.input, async (c) =>
    c.json({ items: await mediaFolders(c.var.rpc.ctx) }, 200),
  )
  .post("/usage", usage.guard, usage.input, async (c) =>
    c.json({ items: await mediaUsage(c.var.rpc.ctx, c.req.valid("json")) }, 200),
  )
  .post("/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, contract.admin.media.update, "media", input.id)
    const { ctx } = c.var.rpc
    await updateMedia(ctx, input, { actor: auditActorOf(ctx.actor), requestId: ctx.requestId })
    return c.json({ ok: true as const }, 200)
  })
  .post("/replace", replace.guard, replace.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, contract.admin.media.replace, "media", input.id)
    await assertRecordAccess(c.var.rpc, contract.admin.media.replace, "media", input.withId)
    const { ctx } = c.var.rpc
    await replaceMedia(ctx, input, { actor: auditActorOf(ctx.actor), requestId: ctx.requestId })
    return c.json({ ok: true as const }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const { id } = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, contract.admin.media.delete, "media", id)
    const rpc = c.var.rpc
    await deleteMedia(
      rpc.ctx,
      { id },
      { actor: auditActorOf(rpc.ctx.actor), requestId: rpc.ctx.requestId },
    )
    return c.json({ ok: true as const }, 200)
  })
