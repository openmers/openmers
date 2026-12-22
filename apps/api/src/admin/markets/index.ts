import { contract } from "@openmers/contract"
import {
  createMarket,
  deleteMarket,
  listMarkets,
  missingTranslations,
  updateMarket,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"

const list = guardOf(contract.admin.markets.list)
const create = fromContract(contract.admin.markets.create)
const update = fromContract(contract.admin.markets.update)
const remove = fromContract(contract.admin.markets.delete)
const missing = fromContract(contract.admin.markets.missingTranslations)

/** Admin markets (`/rpc/admin/markets/*`): CRUD scoped to the request channel. */
export const marketsRoutes = new Hono<RpcEnv>()
  .post("/list", list, async (c) => c.json(await listMarkets(c.var.rpc.ctx), 200))
  .post("/create", purgeShell, create.guard, create.input, async (c) => {
    const item = await createMarket(c.var.rpc.ctx, c.req.valid("json"))
    return c.json({ ok: true as const, item }, 200)
  })
  .post("/update", purgeShell, update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    const item = await updateMarket(c.var.rpc.ctx, input.id, input.patch)
    return c.json({ ok: true as const, item }, 200)
  })
  .post("/delete", purgeShell, remove.guard, remove.input, async (c) => {
    const { id } = c.req.valid("json")
    await deleteMarket(c.var.rpc.ctx, id)
    return c.json({ ok: true as const, id }, 200)
  })
  .post("/missingTranslations", missing.guard, missing.input, async (c) => {
    const { publicId } = c.req.valid("json")
    return c.json(await missingTranslations(c.var.rpc.ctx, publicId), 200)
  })
