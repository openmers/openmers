import { contract } from "@openmers/contract"
import {
  adjustStock,
  getStockLevels,
  importStockCsv,
  listStockHistory,
  listStockLevels,
  StockError,
  setStock,
  transferStock,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess, recordDenial } from "../accessScope"
import {
  assertProductAccess,
  productCondition,
  productDenial,
  productScope,
} from "../products/access"

const levelsList = fromContract(contract.admin.stock.levels.list)
const levelsGet = fromContract(contract.admin.stock.levels.get)
const levelsAdjust = fromContract(contract.admin.stock.levels.adjust)
const levelsTransfer = fromContract(contract.admin.stock.levels.transfer)
const levelsImportCsv = fromContract(contract.admin.stock.levels.importCsv)
const levelsSet = fromContract(contract.admin.stock.levels.set)
const levelsCount = fromContract(contract.admin.stock.levels.count)
const levelsHistory = fromContract(contract.admin.stock.levels.history)

/** Admin variant stock (`/rpc/admin/stock/levels/*`): reads, history, single and bulk writes. */
export const stockLevelRoutes = new Hono<RpcEnv>()
  .post("/list", levelsList.guard, levelsList.input, async (c) => {
    const scoped = await productCondition(c.var.rpc)
    return c.json(await listStockLevels(c.var.rpc.ctx, { ...c.req.valid("json"), scoped }), 200)
  })
  .post("/get", levelsGet.guard, levelsGet.input, async (c) => {
    const { variantPublicId } = c.req.valid("json")
    const procedure = contract.admin.stock.levels.get
    await assertProductAccess(c.var.rpc, procedure, "variants", variantPublicId)
    return c.json(await getStockLevels(c.var.rpc.ctx, variantPublicId), 200)
  })
  .post("/adjust", levelsAdjust.guard, levelsAdjust.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    const procedure = contract.admin.stock.levels.adjust
    await assertProductAccess(context, procedure, "variants", input.variantPublicId)
    await assertRecordAccess(context, procedure, "locations", input.locationPublicId)
    await adjustStock(context.ctx, input)
    return c.json({ ok: true as const }, 200)
  })
  .post("/transfer", levelsTransfer.guard, levelsTransfer.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    const procedure = contract.admin.stock.levels.transfer
    await assertProductAccess(context, procedure, "variants", input.variantPublicId)
    await assertRecordAccess(context, procedure, "locations", input.fromLocationPublicId)
    await assertRecordAccess(context, procedure, "locations", input.toLocationPublicId)
    await transferStock(context.ctx, input)
    return c.json({ ok: true as const }, 200)
  })
  .post("/importCsv", levelsImportCsv.guard, levelsImportCsv.input, async (c) => {
    const context = c.var.rpc
    const procedure = contract.admin.stock.levels.importCsv
    const scope = await productScope(context)
    const mayWrite = async (variantPublicId: string, locationPublicId: string) =>
      !(await productDenial(context, procedure, "variants", variantPublicId, scope)) &&
      !(await recordDenial(context, procedure, "locations", locationPublicId))
    return c.json(await importStockCsv(context.ctx, c.req.valid("json").csv, mayWrite), 200)
  })
  .post("/set", levelsSet.guard, levelsSet.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    const procedure = contract.admin.stock.levels.set
    await assertProductAccess(context, procedure, "variants", input.variantPublicId)
    await assertRecordAccess(context, procedure, "locations", input.locationPublicId)
    await setStock(context.ctx, input)
    return c.json({ ok: true as const }, 200)
  })
  .post("/count", levelsCount.guard, levelsCount.input, async (c) => {
    const { items, locationPublicId, note } = c.req.valid("json")
    const context = c.var.rpc
    const procedure = contract.admin.stock.levels.count
    await assertRecordAccess(context, procedure, "locations", locationPublicId)
    const scope = await productScope(context)
    const results = []
    for (const [index, item] of items.entries()) {
      const { variantPublicId, counted, expected } = item
      const denial = await productDenial(context, procedure, "variants", variantPublicId, scope)
      if (denial) {
        results.push({ ok: false as const, index, code: denial })
        continue
      }
      try {
        await setStock(context.ctx, {
          variantPublicId,
          locationPublicId,
          onHand: counted,
          expectedOnHand: expected,
          reason: "count",
          note,
        })
        results.push({ ok: true as const, index, value: { ok: true as const } })
      } catch (error) {
        if (!(error instanceof StockError)) throw error
        results.push({ ok: false as const, index, code: error.code, message: error.message })
      }
    }
    return c.json(results, 200)
  })
  .post("/history", levelsHistory.guard, levelsHistory.input, async (c) => {
    const input = c.req.valid("json")
    const procedure = contract.admin.stock.levels.history
    await assertProductAccess(c.var.rpc, procedure, "variants", input.variantPublicId)
    return c.json(await listStockHistory(c.var.rpc.ctx, input), 200)
  })
