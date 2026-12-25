import { contract } from "@openmers/contract"
import {
  createPriceList,
  dailyRates,
  deletePriceList,
  duplicatePriceList,
  followPriceList,
  listPriceLists,
  updatePriceList,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const list = fromContract(contract.admin.priceLists.list)
const rates = fromContract(contract.admin.priceLists.rates)
const create = fromContract(contract.admin.priceLists.create)
const update = fromContract(contract.admin.priceLists.update)
const duplicate = fromContract(contract.admin.priceLists.duplicate)
const follow = fromContract(contract.admin.priceLists.follow)
const remove = fromContract(contract.admin.priceLists.delete)

/** Admin price lists (`/rpc/admin/priceLists/*`): one `base` list per channel × currency (409). */
export const priceListsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json(await listPriceLists(c.var.rpc.ctx), 200),
  )
  .post("/rates", rates.guard, rates.input, async (c) =>
    c.json(await dailyRates(c.var.rpc.ctx.platform), 200),
  )
  .post("/create", create.guard, create.input, async (c) => {
    const created = await createPriceList(c.var.rpc.ctx, c.req.valid("json"))
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const updated = await updatePriceList(c.var.rpc.ctx, c.req.valid("json"))
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) => {
    const copy = await duplicatePriceList(c.var.rpc.ctx, c.req.valid("json"))
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...copy }, 200)
  })
  .post("/follow", follow.guard, follow.input, async (c) => {
    const input = c.req.valid("json")
    await followPriceList(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, publicId: input.publicId }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const removed = await deletePriceList(c.var.rpc.ctx, c.req.valid("json"))
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...removed }, 200)
  })
