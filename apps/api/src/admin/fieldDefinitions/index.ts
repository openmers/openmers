import { contract } from "@openmers/contract"
import {
  createFieldDefinition,
  deleteFieldDefinition,
  FIELD_ENTITIES,
  listFieldDefinitions,
  orderFieldDefinitions,
  updateFieldDefinition,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertGlobalAccess } from "../globalAccess"

const shape = contract.admin.fieldDefinitions
const list = fromContract(shape.list)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const remove = fromContract(shape.delete)
const order = fromContract(shape.order)

/** Custom fields (`/rpc/admin/fieldDefinitions/*`): one set for all channels. */
export const fieldDefinitionsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const { entity } = c.req.valid("json")
    const { db } = c.var.rpc.platform
    return c.json({ items: await listFieldDefinitions(db, entity ? [entity] : FIELD_ENTITIES) })
  })
  .post("/create", create.guard, create.input, async (c) => {
    assertGlobalAccess(c.var.rpc, shape.create)
    return c.json({ item: await createFieldDefinition(c.var.rpc.ctx, c.req.valid("json")) })
  })
  .post("/update", update.guard, update.input, async (c) => {
    assertGlobalAccess(c.var.rpc, shape.update)
    const { id, patch } = c.req.valid("json")
    return c.json({ item: await updateFieldDefinition(c.var.rpc.ctx, id, patch) })
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    assertGlobalAccess(c.var.rpc, shape.delete)
    await deleteFieldDefinition(c.var.rpc.ctx, c.req.valid("json").id)
    return c.json({ ok: true as const })
  })
  .post("/order", order.guard, order.input, async (c) => {
    assertGlobalAccess(c.var.rpc, shape.order)
    const { entity, ids } = c.req.valid("json")
    return c.json({ items: await orderFieldDefinitions(c.var.rpc.ctx, entity, ids) })
  })
