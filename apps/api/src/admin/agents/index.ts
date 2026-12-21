import { contract, RpcError } from "@openmers/contract"
import {
  AGENT_TEMPLATES,
  createAgent,
  deleteAgent,
  findAgentRow,
  getAgent,
  listAgentRuns,
  listAgents,
  startAgentRun,
  updateAgent,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { DAILY_LIMIT_MESSAGE, dailyLimitReached, executeAgentRun, runView } from "./run"

const shape = contract.admin.agents
const templates = guardOf(shape.templates)
const list = guardOf(shape.list)
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const remove = fromContract(shape.delete)
const run = fromContract(shape.run)
const runsList = fromContract(shape.runs.list)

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
  .post("/run", run.guard, run.input, async (c) => {
    const rpc = c.var.rpc
    const runtime = rpc.agent
    if (!runtime) throw new RpcError("CONFLICT", { message: "agent is not configured" })
    const row = await findAgentRow(rpc.ctx, c.req.valid("json").publicId)
    if (!row) throw new RpcError("NOT_FOUND", { message: "agent not found" })
    // A run acts with the owner's permissions and session, so only the owner may start one.
    if (row.createdBy !== rpc.admin?.id) {
      throw new RpcError("FORBIDDEN", { message: "only the agent owner can run it" })
    }
    if (await dailyLimitReached(rpc.platform, row.channelId)) {
      throw new RpcError("TOO_MANY", { message: DAILY_LIMIT_MESSAGE })
    }
    const started = await startAgentRun(rpc.platform, row.id, "manual", null, Date.now())
    if (!started) throw new RpcError("CONFLICT", { message: "agent is disabled" })
    const finished = await executeAgentRun(rpc, row, started, runtime)
    return c.json(runView(finished), 200)
  })
  .post("/runs/list", runsList.guard, runsList.input, async (c) => {
    const rpc = c.var.rpc
    const input = c.req.valid("json")
    const row = await findAgentRow(rpc.ctx, input.publicId)
    if (!row) throw new RpcError("NOT_FOUND", { message: "agent not found" })
    const items = await listAgentRuns(rpc.platform, row.id, input.limit ?? 20)
    return c.json({ items: items.map(runView) }, 200)
  })
