import { contract, RpcError } from "@openmers/contract"
import {
  getAddressSettings,
  getStoreLock,
  listShopTexts,
  loadStoreBrand,
  saveShopTexts,
  updateAddressSettings,
  updateStoreBrand,
  updateStoreLock,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"
import { auditActorOf } from "../auditActor"

const settingsGet = guardOf(contract.admin.store.settings.get)
const settingsUpdate = fromContract(contract.admin.store.settings.update)
const textsList = guardOf(contract.admin.store.texts.list)
const textsSave = fromContract(contract.admin.store.texts.save)
const addressesGet = guardOf(contract.admin.store.addresses.get)
const addressesUpdate = fromContract(contract.admin.store.addresses.update)
const lockGet = guardOf(contract.admin.store.lock.get)
const lockUpdate = fromContract(contract.admin.store.lock.update)

/** Store description, address, contact e-mail, logo, closing, page addresses and short texts of the request channel (`/rpc/admin/store/*`). */
export const storeRoutes = new Hono<RpcEnv>()
  .post("/texts/list", textsList, async (c) =>
    c.json({ items: await listShopTexts(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id) }, 200),
  )
  .post("/texts/save", purgeShell, textsSave.guard, textsSave.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const input = c.req.valid("json")
    if (![...ctx.channel.langs, ...ctx.channel.unpublishedLangs].includes(input.lang)) {
      throw new RpcError("INVALID_INPUT", { message: "lang is not supported by this channel" })
    }
    const actor = auditActorOf(ctx.actor)
    return c.json({ items: await saveShopTexts(platform, ctx.channel.id, input, now, actor) }, 200)
  })
  .post("/addresses/get", addressesGet, async (c) =>
    c.json(await getAddressSettings(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post(
    "/addresses/update",
    purgeShell,
    addressesUpdate.guard,
    addressesUpdate.input,
    async (c) => {
      const { platform, ctx, now } = c.var.rpc
      const actor = auditActorOf(ctx.actor)
      const value = c.req.valid("json")
      return c.json(await updateAddressSettings(platform, ctx.channel.id, value, now, actor), 200)
    },
  )
  .post("/lock/get", lockGet, async (c) =>
    c.json(await getStoreLock(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/lock/update", purgeShell, lockUpdate.guard, lockUpdate.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    const actor = auditActorOf(ctx.actor)
    return c.json(
      await updateStoreLock(platform, ctx.channel.id, c.req.valid("json"), now, actor),
      200,
    )
  })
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
