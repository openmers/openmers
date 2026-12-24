import { contract } from "@openmers/contract"
import {
  createLocation,
  deleteLocation,
  listLocations,
  resolveStockSettings,
  updateLocation,
  updateStockSettings,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess } from "../accessScope"
import { stockLevelRoutes } from "./levels"

const settingsGet = guardOf(contract.admin.stock.settings.get)
const settingsUpdate = fromContract(contract.admin.stock.settings.update)
const locationsList = fromContract(contract.admin.stock.locations.list)
const locationsCreate = fromContract(contract.admin.stock.locations.create)
const locationsUpdate = fromContract(contract.admin.stock.locations.update)
const locationsDelete = fromContract(contract.admin.stock.locations.delete)

/** Admin stock (`/rpc/admin/stock/*`): warehouse list/create and variant stock reads/writes. */
export const stockRoutes = new Hono<RpcEnv>()
  .post("/settings/get", settingsGet, async (c) =>
    c.json(await resolveStockSettings(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/settings/update", settingsUpdate.guard, settingsUpdate.input, async (c) =>
    c.json(await updateStockSettings(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/locations/list", locationsList.guard, locationsList.input, async (c) =>
    c.json(await listLocations(c.var.rpc.ctx), 200),
  )
  .post("/locations/create", locationsCreate.guard, locationsCreate.input, async (c) => {
    const created = await createLocation(c.var.rpc.ctx, c.req.valid("json"))
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/locations/update", locationsUpdate.guard, locationsUpdate.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    await assertRecordAccess(
      context,
      contract.admin.stock.locations.update,
      "locations",
      input.publicId,
    )
    const { changed } = await updateLocation(context.ctx, {
      locationPublicId: input.publicId,
      patch: input.patch,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/locations/delete", locationsDelete.guard, locationsDelete.input, async (c) => {
    const { publicId } = c.req.valid("json")
    const procedure = contract.admin.stock.locations.delete
    await assertRecordAccess(c.var.rpc, procedure, "locations", publicId)
    await deleteLocation(c.var.rpc.ctx, publicId)
    return c.json({ ok: true as const }, 200)
  })
  .route("/levels", stockLevelRoutes)
