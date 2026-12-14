import { contract } from "@openmers/contract"
import { addOrderTag, bulkTagOrders, removeOrderTag } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { adminScope } from "../accessScope"
import { adminCtx } from "../commerceCtx"
import { assertOrderAccess } from "../orderAccess"

const add = fromContract(contract.admin.orders.tags.add)
const remove = fromContract(contract.admin.orders.tags.remove)
const bulk = fromContract(contract.admin.orders.tags.bulk)

/** Admin order tags (`/rpc/admin/orders/tags/*`): every route applies the order's own access check. */
export const orderTagsRoutes = new Hono<RpcEnv>()
  .post("/add", add.guard, add.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    await assertOrderAccess(context, input.orderId)
    const { ctx } = await adminCtx(context)
    const { added } = await addOrderTag(ctx, {
      orderPublicId: input.orderId,
      tag: input.tag,
      scope: await adminScope(context, "orders"),
    })
    return c.json({ ok: true as const, added }, 200)
  })
  .post("/remove", remove.guard, remove.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    await assertOrderAccess(context, input.orderId)
    const { ctx } = await adminCtx(context)
    const { removed } = await removeOrderTag(ctx, {
      orderPublicId: input.orderId,
      tag: input.tag,
      scope: await adminScope(context, "orders"),
    })
    return c.json({ ok: true as const, removed }, 200)
  })
  .post("/bulk", bulk.guard, bulk.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    // Every order is held to the same channel and record policy as a single tag write.
    for (const orderId of new Set(input.orderIds)) await assertOrderAccess(context, orderId)
    const { ctx } = await adminCtx(context)
    const result = await bulkTagOrders(ctx, {
      tag: input.tag,
      action: input.action,
      orderIds: input.orderIds,
      scope: await adminScope(context, "orders"),
    })
    return c.json(result, 200)
  })
