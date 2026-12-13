import { contract } from "@openmers/contract"
import { getPrices, listNoPriceVariants, setPrices } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { channelPermission } from "../accessScope"

const get = fromContract(contract.admin.prices.get)
const noPrice = fromContract(contract.admin.prices.noPrice)
const set = fromContract(contract.admin.prices.set)

/** Admin prices (`/rpc/admin/prices/*`): read rows, list unpriced variants and bulk upsert. */
export const pricesRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) =>
    c.json(await getPrices(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/noPrice", noPrice.guard, noPrice.input, async (c) =>
    c.json(await listNoPriceVariants(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/set", set.guard, set.input, async (c) => {
    // Sync copies into other channels' lists: only those where this admin may also write prices.
    const holds = channelPermission(c.var.rpc, contract.admin.prices.set)?.holds ?? (() => false)
    return c.json(await setPrices(c.var.rpc.ctx, { ...c.req.valid("json"), canSyncTo: holds }), 200)
  })
