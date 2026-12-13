import { contract, RpcError } from "@openmers/contract"
import {
  addCustomerTag,
  bulkTagCustomers,
  listAdminCustomerTags,
  removeCustomerTag,
  renameCustomerTag,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { adminCtx } from "../commerceCtx"
import { assertCustomerAccess, customerCondition, customerDenial, customerScope } from "./access"

const add = fromContract(contract.admin.customers.tags.add)
const remove = fromContract(contract.admin.customers.tags.remove)
const list = fromContract(contract.admin.customers.tags.list)
const rename = fromContract(contract.admin.customers.tags.rename)
const bulk = fromContract(contract.admin.customers.tags.bulk)

/** Admin customer tags (`/rpc/admin/customers/tags/*`): thin handlers over `core`. */
export const tagsRoutes = new Hono<RpcEnv>()
  .post("/add", add.guard, add.input, async (c) => {
    const input = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.tags.add, input.customerId)
    const { ctx } = await adminCtx(c.var.rpc)
    const { added } = await addCustomerTag(ctx, {
      customerPublicId: input.customerId,
      tag: input.tag,
    })
    return c.json({ ok: true as const, added }, 200)
  })
  .post("/remove", remove.guard, remove.input, async (c) => {
    const input = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.tags.remove, input.customerId)
    const { ctx } = await adminCtx(c.var.rpc)
    const { removed } = await removeCustomerTag(ctx, {
      customerPublicId: input.customerId,
      tag: input.tag,
    })
    return c.json({ ok: true as const, removed }, 200)
  })
  .post("/list", list.guard, list.input, async (c) => {
    const { ctx } = await adminCtx(c.var.rpc)
    const scope = await customerScope(c.var.rpc)
    return c.json(
      { items: await listAdminCustomerTags(ctx.platform, ctx.channelId, customerCondition(scope)) },
      200,
    )
  })
  .post("/rename", rename.guard, rename.input, async (c) => {
    const input = c.req.valid("json")
    // Renaming touches every tagged customer of the channel, so a record policy may not narrow it.
    if ((await customerScope(c.var.rpc)).kind !== "allowAll") throw new RpcError("FORBIDDEN")
    const { ctx } = await adminCtx(c.var.rpc)
    return c.json(await renameCustomerTag(ctx, { from: input.from, to: input.to }), 200)
  })
  .post("/bulk", bulk.guard, bulk.input, async (c) => {
    const input = c.req.valid("json")
    const scope = await customerScope(c.var.rpc)
    // Outside the policy counts as missing; a shared customer the admin cannot manage as skipped.
    const allowed: string[] = []
    let missing = 0
    let skipped = 0
    for (const id of new Set(input.customerIds)) {
      const denial = await customerDenial(c.var.rpc, contract.admin.customers.tags.bulk, id, scope)
      if (denial === "NOT_FOUND") missing++
      else if (denial) skipped++
      else allowed.push(id)
    }
    if (allowed.length === 0) return c.json({ changed: 0, unchanged: 0, missing, skipped }, 200)
    const { ctx } = await adminCtx(c.var.rpc)
    const result = await bulkTagCustomers(ctx, { ...input, customerIds: allowed })
    return c.json(
      { ...result, missing: result.missing + missing, skipped: result.skipped + skipped },
      200,
    )
  })
