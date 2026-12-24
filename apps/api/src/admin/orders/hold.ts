import { contract, RpcError } from "@openmers/contract"
import {
  issueGuestToken,
  orderAudit,
  orderHistory,
  RESENDABLE_MAILS,
  resendOrderMessage,
  setOrderHold,
  shopOrigin,
} from "@openmers/core"
import { sql } from "drizzle-orm"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { adminCtx } from "../commerceCtx"
import { assertOrderAccess } from "../orderAccess"

const orders = contract.admin.orders
const hold = fromContract(orders.hold)
const release = fromContract(orders.release)
const link = fromContract(orders.customerLink)
const history = fromContract(orders.history)
const resend = fromContract(orders.resendMessage)

const OK = { ok: true as const }

/** `/rpc/admin/orders/{hold,release,history,resendMessage,customerLink}`. */
export const orderHoldRoutes = new Hono<RpcEnv>()
  .post("/hold", hold.guard, hold.input, async (c) => {
    const { id, reason } = c.req.valid("json")
    await assertOrderAccess(c.var.rpc, id)
    const { ctx } = await adminCtx(c.var.rpc)
    await setOrderHold(ctx, { orderPublicId: id, reason })
    return c.json(OK, 200)
  })
  .post("/release", release.guard, release.input, async (c) => {
    const { id } = c.req.valid("json")
    await assertOrderAccess(c.var.rpc, id)
    const { ctx } = await adminCtx(c.var.rpc)
    await setOrderHold(ctx, { orderPublicId: id, reason: null })
    return c.json(OK, 200)
  })
  .post("/history", history.guard, history.input, async (c) => {
    const { id } = c.req.valid("json")
    await assertOrderAccess(c.var.rpc, id)
    const items = (await orderHistory(c.var.rpc.platform, id)).map(({ message, ...item }) => ({
      ...item,
      message: message && {
        ...message,
        canResend: message.channel === "email" && RESENDABLE_MAILS.includes(message.type),
      },
    }))
    return c.json({ items }, 200)
  })
  .post("/resendMessage", resend.guard, resend.input, async (c) => {
    const { id, messageId } = c.req.valid("json")
    await assertOrderAccess(c.var.rpc, id)
    const { type } = await resendOrderMessage(c.var.rpc, { orderPublicId: id, messageId })
    const { ctx } = await adminCtx(c.var.rpc)
    await ctx.platform.atomic([orderAudit(ctx, id, { mailAgain: type }, sql`1 = 1`)])
    return c.json(OK, 200)
  })
  .post("/customerLink", link.guard, link.input, async (c) => {
    const context = c.var.rpc
    const { id } = c.req.valid("json")
    await assertOrderAccess(context, id)
    const origin = shopOrigin(context.ctx.channel, context)
    if (!origin) throw new RpcError("CONFLICT", { message: "the shop has no address yet" })
    const { ctx } = await adminCtx(context)
    await ctx.platform.atomic([orderAudit(ctx, id, { customerLink: true }, sql`1 = 1`)])
    const url = new URL("/order", origin)
    url.searchParams.set("token", await issueGuestToken(ctx, id))
    return c.json({ url: url.toString() }, 200)
  })
