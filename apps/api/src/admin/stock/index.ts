import { contract } from "@openmers/contract"
import {
  adjustStock,
  createLocation,
  deleteLocation,
  getStockLevels,
  importStockCsv,
  listLocations,
  listStockLevels,
  renameLocation,
  resolveStockSettings,
  transferStock,
  updateStockSettings,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess, recordDenial } from "../accessScope"
import {
  assertProductAccess,
  productCondition,
  productDenial,
  productScope,
} from "../products/access"

const settingsGet = guardOf(contract.admin.stock.settings.get)
const settingsUpdate = fromContract(contract.admin.stock.settings.update)
const locationsList = fromContract(contract.admin.stock.locations.list)
const locationsCreate = fromContract(contract.admin.stock.locations.create)
const locationsRename = fromContract(contract.admin.stock.locations.rename)
const locationsDelete = fromContract(contract.admin.stock.locations.delete)
const levelsList = fromContract(contract.admin.stock.levels.list)
const levelsGet = fromContract(contract.admin.stock.levels.get)
const levelsAdjust = fromContract(contract.admin.stock.levels.adjust)
const levelsTransfer = fromContract(contract.admin.stock.levels.transfer)
const levelsImportCsv = fromContract(contract.admin.stock.levels.importCsv)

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
  .post("/locations/rename", locationsRename.guard, locationsRename.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    await assertRecordAccess(
      context,
      contract.admin.stock.locations.rename,
      "locations",
      input.publicId,
    )
    const { changed } = await renameLocation(context.ctx, {
      locationPublicId: input.publicId,
      name: input.name,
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
  .post("/levels/list", levelsList.guard, levelsList.input, async (c) => {
    const scoped = await productCondition(c.var.rpc)
    return c.json(await listStockLevels(c.var.rpc.ctx, { ...c.req.valid("json"), scoped }), 200)
  })
  .post("/levels/get", levelsGet.guard, levelsGet.input, async (c) => {
    const { variantPublicId } = c.req.valid("json")
    const procedure = contract.admin.stock.levels.get
    await assertProductAccess(c.var.rpc, procedure, "variants", variantPublicId)
    return c.json(await getStockLevels(c.var.rpc.ctx, variantPublicId), 200)
  })
  .post("/levels/adjust", levelsAdjust.guard, levelsAdjust.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    const procedure = contract.admin.stock.levels.adjust
    await assertProductAccess(context, procedure, "variants", input.variantPublicId)
    await assertRecordAccess(context, procedure, "locations", input.locationPublicId)
    await adjustStock(context.ctx, input)
    return c.json({ ok: true as const }, 200)
  })
  .post("/levels/transfer", levelsTransfer.guard, levelsTransfer.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    const procedure = contract.admin.stock.levels.transfer
    await assertProductAccess(context, procedure, "variants", input.variantPublicId)
    await assertRecordAccess(context, procedure, "locations", input.fromLocationPublicId)
    await assertRecordAccess(context, procedure, "locations", input.toLocationPublicId)
    await transferStock(context.ctx, input)
    return c.json({ ok: true as const }, 200)
  })
  .post("/levels/importCsv", levelsImportCsv.guard, levelsImportCsv.input, async (c) => {
    const context = c.var.rpc
    const procedure = contract.admin.stock.levels.importCsv
    const scope = await productScope(context)
    const mayWrite = async (variantPublicId: string, locationPublicId: string) =>
      !(await productDenial(context, procedure, "variants", variantPublicId, scope)) &&
      !(await recordDenial(context, procedure, "locations", locationPublicId))
    return c.json(await importStockCsv(context.ctx, c.req.valid("json").csv, mayWrite), 200)
  })
