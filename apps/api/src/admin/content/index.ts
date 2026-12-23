import { contract } from "@openmers/contract"
import {
  createContentEntry,
  createContentType,
  deleteContentEntry,
  deleteContentType,
  getContentEntry,
  listContentEntries,
  listContentTypes,
  renameContentType,
  updateContentEntry,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertGlobalAccess } from "../globalAccess"

const types = contract.admin.contentTypes
const entries = contract.admin.contentEntries
const typeList = guardOf(types.list)
const typeCreate = fromContract(types.create)
const typeUpdate = fromContract(types.update)
const typeDelete = fromContract(types.delete)
const list = fromContract(entries.list)
const get = fromContract(entries.get)
const create = fromContract(entries.create)
const update = fromContract(entries.update)
const remove = fromContract(entries.delete)

const OK = { ok: true as const }

/** Content types (`/rpc/admin/contentTypes/*`): shared by all channels, so a write needs all of them. */
export const contentTypesRoutes = new Hono<RpcEnv>()
  .post("/list", typeList, async (c) =>
    c.json({ items: await listContentTypes(c.var.rpc.platform.db) }, 200),
  )
  .post("/create", typeCreate.guard, typeCreate.input, async (c) => {
    assertGlobalAccess(c.var.rpc, types.create)
    return c.json({ item: await createContentType(c.var.rpc.ctx, c.req.valid("json")) }, 200)
  })
  .post("/update", typeUpdate.guard, typeUpdate.input, async (c) => {
    assertGlobalAccess(c.var.rpc, types.update)
    const { id, name } = c.req.valid("json")
    return c.json({ item: await renameContentType(c.var.rpc.ctx, id, name) }, 200)
  })
  .post("/delete", typeDelete.guard, typeDelete.input, async (c) => {
    assertGlobalAccess(c.var.rpc, types.delete)
    await deleteContentType(c.var.rpc.ctx, c.req.valid("json").id)
    return c.json(OK, 200)
  })

/** Entries of content types (`/rpc/admin/contentEntries/*`). */
export const contentEntriesRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json(await listContentEntries(c.var.rpc.platform.db, c.req.valid("json")), 200),
  )
  .post("/get", get.guard, get.input, async (c) =>
    c.json({ item: await getContentEntry(c.var.rpc.platform.db, c.req.valid("json").id) }, 200),
  )
  .post("/create", create.guard, create.input, async (c) => {
    assertGlobalAccess(c.var.rpc, entries.create)
    return c.json({ item: await createContentEntry(c.var.rpc.ctx, c.req.valid("json")) }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    assertGlobalAccess(c.var.rpc, entries.update)
    return c.json({ item: await updateContentEntry(c.var.rpc.ctx, c.req.valid("json")) }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    assertGlobalAccess(c.var.rpc, entries.delete)
    await deleteContentEntry(c.var.rpc.ctx, c.req.valid("json").id)
    return c.json(OK, 200)
  })
