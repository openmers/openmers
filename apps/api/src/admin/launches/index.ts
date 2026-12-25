import { contract, RpcError } from "@openmers/contract"
import {
  createLaunch,
  deleteLaunch,
  endLaunch,
  getLaunch,
  listLaunches,
  scheduleLaunch,
  unscheduleLaunch,
  updateLaunch,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess, type Procedure } from "../accessScope"

const shape = contract.admin.launches
const list = fromContract(shape.list)
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const schedule = fromContract(shape.schedule)
const unschedule = fromContract(shape.unschedule)
const end = fromContract(shape.end)
const remove = fromContract(shape.delete)

type Contents = { promotions?: string[]; priceLists?: string[]; theme?: Record<string, unknown> }

/** A launch gives nobody more than they may do by hand. */
async function assertContents(rpc: ApiContext, procedure: Procedure, contents: Contents) {
  const need = (permission: string, used: boolean) => {
    if (!used || rpc.ctx.actor.permissions.has(permission)) return
    throw new RpcError("FORBIDDEN", { message: `this launch needs the ${permission} permission` })
  }
  need("prices:write", (contents.priceLists ?? []).length > 0)
  need("themes:write", Object.keys(contents.theme ?? {}).length > 0)
  for (const id of contents.promotions ?? []) {
    await assertRecordAccess(rpc, procedure, "promotions", id)
  }
}

/** The same check for one that is saved already. */
async function assertLaunch(rpc: ApiContext, procedure: Procedure, publicId: string) {
  const launch = await getLaunch(rpc.ctx, publicId)
  const alive = launch.promotions.filter((promotion) => promotion.name !== null)
  await assertContents(rpc, procedure, {
    theme: launch.theme,
    promotions: alive.map((promotion) => promotion.publicId),
    priceLists: launch.priceLists.map((priceList) => priceList.publicId),
  })
}

/** Admin launches (`/rpc/admin/launches/*`) of the request's sales channel. */
export const launchesRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json({ items: await listLaunches(c.var.rpc.ctx) }, 200),
  )
  .post("/get", get.guard, get.input, async (c) =>
    c.json(await getLaunch(c.var.rpc.ctx, c.req.valid("json").publicId), 200),
  )
  .post("/create", create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    await assertContents(c.var.rpc, shape.create, input)
    return c.json(await createLaunch(c.var.rpc.ctx, input), 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertLaunch(c.var.rpc, shape.update, input.publicId)
    await assertContents(c.var.rpc, shape.update, input)
    const launch = await updateLaunch(c.var.rpc.ctx, input)
    if (launch.status !== "draft") c.var.rpc.invalidateCommerce?.()
    return c.json(launch, 200)
  })
  .post("/schedule", schedule.guard, schedule.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertLaunch(c.var.rpc, shape.schedule, publicId)
    const launch = await scheduleLaunch(c.var.rpc.ctx, publicId)
    c.var.rpc.invalidateCommerce?.()
    return c.json(launch, 200)
  })
  .post("/unschedule", unschedule.guard, unschedule.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertLaunch(c.var.rpc, shape.unschedule, publicId)
    const launch = await unscheduleLaunch(c.var.rpc.ctx, publicId)
    c.var.rpc.invalidateCommerce?.()
    return c.json(launch, 200)
  })
  .post("/end", end.guard, end.input, async (c) => {
    const input = c.req.valid("json")
    await assertLaunch(c.var.rpc, shape.end, input.publicId)
    const launch = await endLaunch(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json(launch, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    await deleteLaunch(c.var.rpc.ctx, c.req.valid("json").publicId)
    return c.json({ ok: true as const }, 200)
  })
