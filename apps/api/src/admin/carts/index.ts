import { contract } from "@openmers/contract"
import {
  commerceSession,
  listAbandonedCarts,
  remindCart,
  resolveCartReminderSettings,
  updateCartReminderSettings,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { loadCart } from "../../shop/cart/current"
import { auditActorOf } from "../auditActor"
import { adminCtx } from "../commerceCtx"
import { withContacts } from "../contactPrivacy"
import { customerCondition, customerScope } from "../customers/access"

const abandonedList = fromContract(contract.admin.carts.abandonedList)
const remind = fromContract(contract.admin.carts.remind)
const reminderGet = guardOf(contract.admin.carts.reminder.get)
const reminderUpdate = fromContract(contract.admin.carts.reminder.update)

/** Admin carts (`/rpc/admin/carts/*`): abandoned carts and the per-channel reminder settings. */
export const cartsRoutes = new Hono<RpcEnv>()
  .post("/abandonedList", abandonedList.guard, abandonedList.input, async (c) => {
    const rpc = c.var.rpc
    const page = await listAbandonedCarts(rpc.platform, {
      ...c.req.valid("json"),
      channelId: rpc.ctx.channel.id,
      now: rpc.now,
      scoped: customerCondition(await customerScope(rpc)),
    })
    // shortcut: one load per row (page ≤ 100); store a cart total if this gets slow.
    const items = await Promise.all(
      page.items.map(async ({ customer: owner, ...row }) => {
        // price as the owner would see it: their commerce groups drive prices, tax and promotions
        const customer = owner
          ? { ...owner, ...(await commerceSession(rpc.platform, owner.id)) }
          : undefined
        const loaded = await loadCart({ ...rpc, customer }, row.cartId)
        const lines = (loaded?.data.lines ?? []).map(({ name, quantity }) => ({ name, quantity }))
        return { ...withContacts(rpc, row), total: loaded?.totals.gross ?? 0, lines }
      }),
    )
    return c.json({ items, nextCursor: page.nextCursor }, 200)
  })
  .post("/remind", remind.guard, remind.input, async (c) => {
    const rpc = c.var.rpc
    const { ctx } = await adminCtx(rpc)
    await remindCart(ctx, {
      cartPublicId: c.req.valid("json").cartId,
      actor: auditActorOf(ctx.actor),
      scoped: customerCondition(await customerScope(rpc)),
    })
    return c.json({ ok: true as const }, 200)
  })
  .post("/reminder/get", reminderGet, async (c) =>
    c.json(await resolveCartReminderSettings(c.var.rpc.platform.db, c.var.rpc.ctx.channel.id), 200),
  )
  .post("/reminder/update", reminderUpdate.guard, reminderUpdate.input, async (c) => {
    const rpc = c.var.rpc
    const actor = rpc.ctx.actor
    const auditActor =
      actor.type === "admin" || actor.type === "app" || actor.type === "apiKey"
        ? { type: actor.type, id: actor.id }
        : { type: "system" as const }
    const ctx = { platform: rpc.platform, channelId: rpc.ctx.channel.id, now: rpc.now }
    return c.json(await updateCartReminderSettings(ctx, c.req.valid("json"), auditActor), 200)
  })
