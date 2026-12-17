import { contract } from "@openmers/contract"
import {
  AGENT_TEMPLATES,
  createAgent,
  deleteAgent,
  getAgent,
  listAgents,
  updateAgent,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const shape = contract.admin.agents
const templates = guardOf(shape.templates)
const list = guardOf(shape.list)
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const remove = fromContract(shape.delete)

/** Admin agents (`/rpc/admin/agents/*`): templates catalog and channel-scoped agent configuration. */
export const agentsRoutes = new Hono<RpcEnv>()
  .post("/templates", templates, (c) => c.json({ items: AGENT_TEMPLATES }, 200))
  .post("/list", list, async (c) => c.json({ items: await listAgents(c.var.rpc.ctx) }, 200))
  .post("/get", get.guard, get.input, async (c) =>
    c.json(await getAgent(c.var.rpc.ctx, c.req.valid("json").publicId), 200),
  )
  .post("/create", create.guard, create.input, async (c) =>
    c.json(await createAgent(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/update", update.guard, update.input, async (c) =>
    c.json(await updateAgent(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/delete", remove.guard, remove.input, async (c) => {
    const result = await deleteAgent(c.var.rpc.ctx, c.req.valid("json").publicId)
    return c.json({ ok: true as const, ...result }, 200)
  })
