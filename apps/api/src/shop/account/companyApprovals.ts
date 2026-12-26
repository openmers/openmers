import { contract } from "@openmers/contract"
import { type ApprovalItem, decideApproval, listApprovals, resumeApproval } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { setCartCookie } from "../cart/current"
import { requireCustomer } from "./requireCustomer"

const shape = contract.shop.account.company.approvals

function toView({ approval, ...item }: ApprovalItem) {
  const { decision } = approval
  return {
    ...item,
    requestedAt: approval.requestedAt,
    note: approval.note,
    status: decision ? (decision.approved ? "approved" : "rejected") : ("waiting" as const),
    reason: decision?.reason ?? null,
    total: approval.total,
    currency: approval.currency,
    lines: approval.lines.map(({ name, sku, quantity, amount }) => ({
      name,
      sku,
      quantity,
      amount,
    })),
  } as const
}

/** Orders waiting for an approver of the company (`/rpc/shop/account/company/approvals/*`). */
export const companyApprovalRoutes = new Hono<RpcEnv>()
  .post("/list", async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const items = await listApprovals(context.platform, {
      customerId: customer.id,
      channelId: context.ctx.channel.id,
    })
    return c.json(shopOutput(shape.list)({ items: items.map(toView) }), 200)
  })
  .post("/decide", shopInput(shape.decide), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const { id, version, approve, reason } = c.req.valid("json")
    await decideApproval(context.ctx, {
      customerId: customer.id,
      cartPublicId: id,
      version,
      approved: approve,
      reason: reason || null,
    })
    return c.json({ ok: true as const }, 200)
  })
  .post("/resume", shopInput(shape.resume), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const { id } = c.req.valid("json")
    await resumeApproval(context.ctx, {
      customerId: customer.id,
      channelId: context.ctx.channel.id,
      cartPublicId: id,
    })
    await setCartCookie(context, id)
    return c.json({ ok: true as const }, 200)
  })
