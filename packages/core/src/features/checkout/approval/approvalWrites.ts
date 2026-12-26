import { sql } from "drizzle-orm"
import type { Ctx } from "../../../ctx"
import { type AtomicStatement, affected, sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { CART_TTL_MS, type CartApproval, type CartData, type CartTotals } from "../../cart"
import { rolesWithAbility } from "../../companies"
import { enqueueStatement } from "../../outbox"
import { APPROVAL_DECIDED, APPROVAL_REQUESTED } from "../events"
import { orderCompanyGuardSql } from "../reserve/orderCompany"
import { CheckoutError } from "../types"
import { approvalAmount } from "./approvalRule"

type ApprovalCtx = Pick<Ctx, "platform" | "now" | "requestId">

/** Approved company in which this customer may answer. */
export const approverGuardSql = (customerId: number) => sql`EXISTS (SELECT 1
  FROM "company_members" m JOIN "companies" c ON c."id" = m."company_id"
  WHERE m."company_id" = "carts"."company_id" AND m."customer_id" = ${customerId}
    AND c."status" = 'approved'
    AND m."role" IN (SELECT value FROM json_each(${JSON.stringify(rolesWithAbility("approve"))})))`

const inState = (cartPublicId: string, version: number, status: string) =>
  sql`EXISTS (SELECT 1 FROM "carts" WHERE "public_id" = ${cartPublicId}
    AND "version" = ${version} AND "status" = ${status})`

function auditRow(ctx: ApprovalCtx, after: Record<string, unknown>, guard: ReturnType<typeof sql>) {
  return auditStatement(
    ctx.platform.db,
    {
      actor: { type: "system" },
      action: "companies:approval",
      entityType: "cart",
      entityPublicId: String(after.cart),
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
    guard,
  )
}

/** Puts the cart aside until an approver of the company answers; the approvers get a mail. */
export async function requestApproval(
  ctx: ApprovalCtx,
  input: {
    data: CartData
    totals: CartTotals
    companyId: number
    customerId: number
    note: string | null
    lang: string
  },
): Promise<void> {
  const { data, totals, companyId, customerId } = input
  if (data.lines.length === 0) throw new CheckoutError("INVALID_INPUT", "cart is empty")
  if (totals.unavailable.length > 0) {
    throw new CheckoutError("INVALID_INPUT", "cart has unavailable lines")
  }
  // The amount is only complete with the delivery fee in it.
  if (totals.shipping.needsShipping && totals.shipping.methodId === null) {
    throw new CheckoutError("INVALID_INPUT", "shipping method not selected")
  }
  const { publicId, version } = data.cart
  const amounts = new Map(totals.lines.map((line) => [line.lineId, line.gross]))
  const approval: CartApproval = {
    companyId,
    requestedAt: ctx.now,
    lang: input.lang,
    note: input.note,
    total: approvalAmount(totals),
    currency: totals.currency,
    lines: data.lines.map((line) => ({
      variant: line.variantPublicId,
      lineKey: line.lineKey,
      name: line.name,
      sku: line.sku,
      quantity: line.quantity,
      amount: amounts.get(line.id) ?? 0,
    })),
  }
  const guard = inState(publicId, version, "active")
  const allowed = orderCompanyGuardSql(customerId, companyId)
  const stmts: AtomicStatement[] = [
    enqueueStatement(
      ctx.platform.db,
      { kind: "event", event: APPROVAL_REQUESTED.name, payload: { cart: publicId } },
      ctx.now,
      sql`${guard} AND ${allowed}`,
    ),
    auditRow(
      ctx,
      { cart: publicId, total: approval.total, currency: approval.currency },
      sql`${guard} AND ${allowed}`,
    ),
    sqlStatement(sql`UPDATE "carts" SET "status" = 'awaiting_approval', "company_id" = ${companyId},
        "approval" = ${JSON.stringify(approval)}, "version" = "version" + 1,
        "updated_at" = ${ctx.now}, "expires_at" = ${ctx.now + CART_TTL_MS}
      WHERE "public_id" = ${publicId} AND "version" = ${version} AND "status" = 'active'
        AND "customer_id" = ${customerId} AND ${allowed}`),
  ]
  const result = await ctx.platform.atomic(stmts)
  if (!affected(result, stmts.length - 1)) throw new CheckoutError("CART_CHANGED", "cart changed")
}

/** The approver's answer, once; `CONFLICT` when somebody answered or the buyer took it back. */
export async function decideApproval(
  ctx: ApprovalCtx,
  input: {
    customerId: number
    cartPublicId: string
    version: number
    approved: boolean
    reason: string | null
  },
): Promise<void> {
  const { cartPublicId, version, customerId } = input
  const decision = {
    approved: input.approved,
    at: ctx.now,
    by: customerId,
    reason: input.reason,
  }
  const may = sql`EXISTS (SELECT 1 FROM "carts" WHERE "public_id" = ${cartPublicId}
    AND "version" = ${version} AND "status" = 'awaiting_approval'
    AND json_extract("approval", '$.decision') IS NULL AND ${approverGuardSql(customerId)})`
  const stmts: AtomicStatement[] = [
    enqueueStatement(
      ctx.platform.db,
      { kind: "event", event: APPROVAL_DECIDED.name, payload: { cart: cartPublicId } },
      ctx.now,
      may,
    ),
    auditRow(ctx, { cart: cartPublicId, approved: input.approved, customer: customerId }, may),
    sqlStatement(sql`UPDATE "carts"
      SET "approval" = json_set("approval", '$.decision', json(${JSON.stringify(decision)})),
        "version" = "version" + 1, "updated_at" = ${ctx.now}, "expires_at" = ${ctx.now + CART_TTL_MS}
      WHERE "public_id" = ${cartPublicId} AND ${may}`),
  ]
  const result = await ctx.platform.atomic(stmts)
  if (!affected(result, stmts.length - 1)) {
    throw new CheckoutError("CONFLICT", "this order no longer waits for an answer")
  }
}

/** The buyer goes on with the order: to pay it once approved, or to change it. */
export async function resumeApproval(
  ctx: Pick<ApprovalCtx, "platform" | "now">,
  input: { customerId: number; channelId: number; cartPublicId: string },
): Promise<void> {
  const result = await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "carts" SET "status" = 'active', "version" = "version" + 1,
        "updated_at" = ${ctx.now}, "expires_at" = ${ctx.now + CART_TTL_MS}
      WHERE "public_id" = ${input.cartPublicId} AND "status" = 'awaiting_approval'
        AND "customer_id" = ${input.customerId} AND "channel_id" = ${input.channelId}`),
  ])
  if (!affected(result, 0)) throw new CheckoutError("NOT_FOUND", "order not found")
}
