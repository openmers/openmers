import { contract } from "@openmers/contract"
import {
  clearPrices,
  getPrices,
  importPrices,
  listNoPriceVariants,
  listPrices,
  setPrices,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { channelPermission } from "../accessScope"
import { productCondition, productVariantGate } from "../products/access"

const get = fromContract(contract.admin.prices.get)
const list = fromContract(contract.admin.prices.list)
const clear = fromContract(contract.admin.prices.clear)
const importCsv = fromContract(contract.admin.prices.importCsv)
const noPrice = fromContract(contract.admin.prices.noPrice)
const set = fromContract(contract.admin.prices.set)

/** Admin prices (`/rpc/admin/prices/*`): read rows, list unpriced variants and bulk upsert. */
export const pricesRoutes = new Hono<RpcEnv>()
  // Reads leave out variants of products outside the admin's `products` policy.
  .post("/get", get.guard, get.input, async (c) => {
    const scoped = await productCondition(c.var.rpc)
    return c.json(await getPrices(c.var.rpc.ctx, { ...c.req.valid("json"), scoped }), 200)
  })
  .post("/list", list.guard, list.input, async (c) => {
    const scoped = await productCondition(c.var.rpc)
    return c.json(await listPrices(c.var.rpc.ctx, { ...c.req.valid("json"), scoped }), 200)
  })
  .post("/clear", clear.guard, clear.input, async (c) => {
    const mayWrite = await productVariantGate(c.var.rpc, contract.admin.prices.clear)
    return c.json(await clearPrices(c.var.rpc.ctx, { ...c.req.valid("json"), mayWrite }), 200)
  })
  .post("/importCsv", importCsv.guard, importCsv.input, async (c) => {
    const procedure = contract.admin.prices.importCsv
    const holds = channelPermission(c.var.rpc, procedure)?.holds ?? (() => false)
    const mayWrite = await productVariantGate(c.var.rpc, procedure)
    return c.json(
      await importPrices(c.var.rpc.ctx, { ...c.req.valid("json"), canSyncTo: holds, mayWrite }),
      200,
    )
  })
  .post("/noPrice", noPrice.guard, noPrice.input, async (c) => {
    const scoped = await productCondition(c.var.rpc)
    return c.json(await listNoPriceVariants(c.var.rpc.ctx, { ...c.req.valid("json"), scoped }), 200)
  })
  .post("/set", set.guard, set.input, async (c) => {
    const procedure = contract.admin.prices.set
    // Sync copies into other channels' lists: only those where this admin may also write prices.
    const holds = channelPermission(c.var.rpc, procedure)?.holds ?? (() => false)
    // An entry whose variant is outside the admin's `products` policy is not written or synced.
    const mayWrite = await productVariantGate(c.var.rpc, procedure)
    return c.json(
      await setPrices(c.var.rpc.ctx, { ...c.req.valid("json"), canSyncTo: holds, mayWrite }),
      200,
    )
  })
