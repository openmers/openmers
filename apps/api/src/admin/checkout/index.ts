import { contract } from "@openmers/contract"
import {
  getCheckoutFields,
  getCheckoutOptions,
  updateCheckoutFields,
  updateCheckoutOptions,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"
import { auditActorOf } from "../auditActor"

const shape = contract.admin.checkout
const fieldsGet = guardOf(shape.fields.get)
const fieldsUpdate = fromContract(shape.fields.update)
const optionsGet = guardOf(shape.options.get)
const optionsUpdate = fromContract(shape.options.update)

/** Checkout address field settings of the request channel (`/rpc/admin/checkout/*`). */
export const checkoutRoutes = new Hono<RpcEnv>()
  .post("/options/get", optionsGet, async (c) =>
    c.json(await getCheckoutOptions(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/options/update", purgeShell, optionsUpdate.guard, optionsUpdate.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const actor = auditActorOf(ctx.actor)
    const patch = c.req.valid("json")
    return c.json(await updateCheckoutOptions(platform, ctx.channel.id, patch, now, actor), 200)
  })
  .post("/fields/get", fieldsGet, async (c) =>
    c.json(await getCheckoutFields(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/fields/update", purgeShell, fieldsUpdate.guard, fieldsUpdate.input, async (c) => {
    const rpc = c.var.rpc
    const fields = await updateCheckoutFields(
      rpc.platform,
      rpc.ctx.channel.id,
      c.req.valid("json"),
      rpc.now,
      auditActorOf(rpc.ctx.actor),
    )
    return c.json(fields, 200)
  })
