import { contract, RpcError } from "@openmers/contract"
import {
  createShippingMethod,
  deleteShippingMethod,
  duplicateShippingMethod,
  getShippingMethod,
  getShippingOptions,
  listShippingMethods,
  setShippingMethodChannels,
  updateShippingMethod,
  updateShippingOptions,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"
import { assertRecordAccess } from "../accessScope"
import { auditActorOf } from "../auditActor"

const optionsGet = guardOf(contract.admin.shippingMethods.optionsGet)
const optionsUpdate = fromContract(contract.admin.shippingMethods.optionsUpdate)
const list = fromContract(contract.admin.shippingMethods.list)
const get = fromContract(contract.admin.shippingMethods.get)
const create = fromContract(contract.admin.shippingMethods.create)
const update = fromContract(contract.admin.shippingMethods.update)
const duplicate = fromContract(contract.admin.shippingMethods.duplicate)
const remove = fromContract(contract.admin.shippingMethods.delete)
const setChannels = fromContract(contract.admin.shippingMethods.setChannels)

/** Admin shipping methods (`/rpc/admin/shippingMethods/*`): thin handlers over `core`. */
export const shippingMethodsRoutes = new Hono<RpcEnv>()
  .post("/optionsGet", optionsGet, async (c) =>
    c.json(await getShippingOptions(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/optionsUpdate", optionsUpdate.guard, optionsUpdate.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const actor = auditActorOf(ctx.actor)
    const patch = c.req.valid("json")
    return c.json(await updateShippingOptions(platform, ctx.channel.id, patch, now, actor), 200)
  })
  .post("/list", list.guard, list.input, async (c) =>
    c.json(await listShippingMethods(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/get", get.guard, get.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.shippingMethods.get,
      "shippingMethods",
      publicId,
    )
    const method = await getShippingMethod(c.var.rpc.ctx, publicId)
    if (!method) throw new RpcError("NOT_FOUND", { message: "shipping method not found" })
    return c.json(method, 200)
  })
  .post("/create", purgeShell, create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    const created = await createShippingMethod(c.var.rpc.ctx, {
      ...input,
      calculatorArgs: input.calculatorArgs ?? {},
    })
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/update", purgeShell, update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.shippingMethods.update,
      "shippingMethods",
      input.publicId,
    )
    const updated = await updateShippingMethod(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.shippingMethods.duplicate,
      "shippingMethods",
      publicId,
    )
    const created = await duplicateShippingMethod(c.var.rpc.ctx, { publicId })
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/delete", purgeShell, remove.guard, remove.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.shippingMethods.delete,
      "shippingMethods",
      input.publicId,
    )
    const deleted = await deleteShippingMethod(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...deleted }, 200)
  })
  .post("/setChannels", purgeShell, setChannels.guard, setChannels.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.shippingMethods.setChannels,
      "shippingMethods",
      input.publicId,
      input.channelIds,
    )
    const result = await setShippingMethodChannels(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...result }, 200)
  })
