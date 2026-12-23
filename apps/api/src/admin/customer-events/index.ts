import { contract } from "@openmers/contract"
import { getCustomerEvents, updateCustomerEvents } from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"
import { auditActorOf } from "../auditActor"

const get = guardOf(contract.admin.customerEvents.get)
const update = fromContract(contract.admin.customerEvents.update)

/** Pixels of the request channel (`/rpc/admin/customerEvents/*`). */
export const customerEventsRoutes = new Hono<RpcEnv>()
  .post("/get", get, async (c) =>
    c.json(await getCustomerEvents(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/update", purgeShell, update.guard, update.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const actor = auditActorOf(ctx.actor)
    const value = c.req.valid("json")
    return c.json(await updateCustomerEvents(platform, ctx.channel.id, value, now, actor), 200)
  })
