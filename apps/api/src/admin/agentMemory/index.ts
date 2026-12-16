import { contract } from "@openmers/contract"
import {
  createAgentMemory,
  deleteAgentMemory,
  listAgentMemories,
  updateAgentMemory,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const shape = contract.admin.agentMemory
const list = guardOf(shape.list)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const remove = fromContract(shape.delete)

/** Admin store memory (`/rpc/admin/agentMemory/*`): channel-scoped facts, rules and notes. */
export const agentMemoryRoutes = new Hono<RpcEnv>()
  .post("/list", list, async (c) => c.json({ items: await listAgentMemories(c.var.rpc.ctx) }, 200))
  .post("/create", create.guard, create.input, async (c) =>
    c.json(await createAgentMemory(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/update", update.guard, update.input, async (c) =>
    c.json(await updateAgentMemory(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/delete", remove.guard, remove.input, async (c) => {
    const result = await deleteAgentMemory(c.var.rpc.ctx, c.req.valid("json").publicId)
    return c.json({ ok: true as const, ...result }, 200)
  })
