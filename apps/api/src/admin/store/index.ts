import { contract } from "@openmers/contract"
import { loadStoreBrand, updateStoreBrand } from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"
import { auditActorOf } from "../auditActor"

const settingsGet = guardOf(contract.admin.store.settings.get)
const settingsUpdate = fromContract(contract.admin.store.settings.update)

/** Store description, address, contact e-mail and logo of the request channel (`/rpc/admin/store/*`). */
export const storeRoutes = new Hono<RpcEnv>()
  .post("/settings/get", settingsGet, async (c) =>
    c.json(await loadStoreBrand(c.var.rpc.platform, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/settings/update", purgeShell, settingsUpdate.guard, settingsUpdate.input, async (c) => {
    const rpc = c.var.rpc
    const brand = await updateStoreBrand(
      rpc.platform,
      rpc.ctx.channel.id,
      c.req.valid("json"),
      rpc.now,
      auditActorOf(rpc.ctx.actor),
    )
    return c.json(brand, 200)
  })
