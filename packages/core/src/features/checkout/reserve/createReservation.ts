import { checkoutReservations } from "@openmers/db"
import { sql } from "drizzle-orm"
import {
  type AtomicStatement,
  affected,
  guardedInsertStatement,
  type Platform,
  sqlStatement,
} from "../../../platform"
import type { CartData, CartTotals } from "../../cart"
import { toAddress } from "../../cart/calculate/steps/quoteShipping"
import { minOrderTotal, qtyRules } from "../../cart/rules"
import { newPublicId } from "../../ids"
import { buildUsageStatements } from "../../promotions"
import { lowStockConfig, reserveStatements, type StockRef, stockOpGuard } from "../../stock"
import { approvalState } from "../approval/approvalRule"
import { CheckoutError } from "../types"
import { allocateStock, buildSnapshot, type SnapshotInput } from "./buildSnapshot"
import { availableCredit, creditHoldGuard } from "./creditHold"
import { orderCompanyAllowed, orderCompanyGuardSql, readOrderCompany } from "./orderCompany"

export type ReservationSource = "web" | "agent" | "admin" | "api"

export type CreateReservationInput = {
  /** `loadCartData` + `calculate` output; the conditional write is bound to the `version` read. */
  data: CartData
  totals: CartTotals
  paymentMethodId: number
  expiresAt: number
  source?: ReservationSource
  /**
   * Company resolved by the caller for this customer; `null` for no company. Omitted keeps the
   * cart's own company (and so the old behaviour). A company is guarded in the atomic() condition.
   */
  companyId?: number | null
} & Pick<
  SnapshotInput,
  | "consents"
  | "legalPolicyVersion"
  | "legalPages"
  | "attribution"
  | "customerNote"
  | "appFields"
  | "storeCredit"
  | "lang"
>

function assertReservable(data: CartData, totals: CartTotals): void {
  if (data.cart.status !== "active") throw new CheckoutError("CART_CHANGED", "cart is not active")
  if (data.lines.length === 0) throw new CheckoutError("INVALID_INPUT", "cart is empty")
  if (totals.unavailable.length > 0)
    throw new CheckoutError("INVALID_INPUT", "cart has unavailable lines")
  if (totals.shipping.needsShipping && totals.shipping.methodId === null) {
    throw new CheckoutError("INVALID_INPUT", "shipping method not selected")
  }
  // A delivered (non-pickup) order needs a destination; tax and the zone also depend on it.
  const method = totals.shipping.options.find((o) => o.methodId === totals.shipping.methodId)
  if (method && method.pickupLocationId === null && !toAddress(data.cart.shippingAddress)) {
    throw new CheckoutError("INVALID_INPUT", "shipping address required")
  }
  // Variant minimum quantity and order multiple (pure rule already in cart/rules).
  for (const line of data.lines) {
    const qty = qtyRules(line.quantity, {
      min: line.minOrderQty ?? undefined,
      step: line.orderMultiple ?? undefined,
    })
    if (!qty.ok) throw new CheckoutError("INVALID_INPUT", `quantity rule: ${qty.code}`)
  }
  // Channel minimum order amount, compared on the gross total before shipping.
  const orderGross = totals.gross - totals.shipping.gross - totals.tip
  const minAmount = data.minOrderAmounts?.[data.cart.currency] ?? null
  const total = minOrderTotal(orderGross, minAmount)
  if (!total.ok) {
    throw new CheckoutError("INVALID_INPUT", `minimum order total: ${total.shortBy} short`)
  }
}

/**
 * Reservation (05-sepet §3): one `atomic()`, all statements conditional, all-or-nothing without
 * raising:
 * 1. `INSERT checkout_reservations ... WHERE` the cart is still at the `version` read and
 *    `active` + every line has enough sellable stock (`stockOpGuard`).
 * 2. Promotion usage (`buildUsageStatements`), guarded by the reservation existing as `active`
 *    and by the limits. That guard looks up the reservation row, so it cannot go into statement
 *    1's condition; if it fails, statement 3 deletes the new reservation (no usage row written).
 * 4. Stock reservation + movements, extra guard "reservation exists as `active`": nothing is
 *    written if 1 skipped or 3 deleted.
 * On failure the cause is told apart: 3 deleted -> coupon (limit reached, disabled or out of
 * its date window); 1 skipped -> one read round checks the cart version, unchanged means stock.
 */
export async function createReservation(
  ctx: { platform: Pick<Platform, "atomic" | "batch" | "db">; now: number },
  input: CreateReservationInput,
): Promise<{ publicId: string }> {
  const { data, totals, now } = { ...input, now: ctx.now }
  assertReservable(data, totals)
  const companyId = input.companyId === undefined ? data.cart.companyId : input.companyId
  const cartData: CartData = { ...data, cart: { ...data.cart, companyId } }
  const customerId = cartData.cart.customerId
  if (companyId !== null) {
    if (customerId === null) {
      throw new CheckoutError("COMPANY_ORDER_NOT_ALLOWED", "order has no customer for the company")
    }
    const state = await readOrderCompany(ctx.platform, customerId, companyId)
    if (!orderCompanyAllowed(state)) {
      throw new CheckoutError("COMPANY_ORDER_NOT_ALLOWED", "company cannot place orders")
    }
    // The staff of the shop answer for the orders they place themselves.
    const asks = (input.source ?? "web") === "web"
    if (asks && approvalState({ id: companyId, state }, data, totals) === "needed") {
      throw new CheckoutError("APPROVAL_REQUIRED", "an approver of the company has to agree")
    }
  }
  // an order the buyer collects leaves from that place, not from the first one with stock
  const place = totals.shipping.options.find(
    (option) => option.methodId === totals.shipping.methodId,
  )?.pickupLocationId
  const allocation = allocateStock(
    place == null ? data : { ...data, stock: data.stock.filter((s) => s.locationId === place) },
  )
  const publicId = newPublicId("rsv_")
  const resId = sql`(SELECT "id" FROM "checkout_reservations" WHERE "public_id" = ${publicId})`
  const ref: StockRef = { type: "reservation", id: resId }
  const cartHolds = sql`EXISTS (SELECT 1 FROM "carts" WHERE "id" = ${data.cart.id}
    AND "version" = ${data.cart.version} AND "status" = 'active')`
  const stockHolds = allocation.length > 0 ? stockOpGuard("reserve", allocation, ref) : sql`1 = 1`
  const companyHolds =
    companyId !== null && customerId !== null
      ? orderCompanyGuardSql(customerId, companyId)
      : sql`1 = 1`

  const insert = guardedInsertStatement(
    checkoutReservations,
    {
      publicId,
      cartId: data.cart.id,
      channelId: data.cart.channelId,
      snapshot: buildSnapshot({ ...input, data: cartData, allocation, now }),
      paymentMethodId: input.paymentMethodId,
      status: "active",
      expiresAt: input.expiresAt,
      source: input.source ?? "web",
      createdAt: now,
      updatedAt: now,
    },
    sql`${cartHolds} AND ${stockHolds} AND ${companyHolds}
      AND ${creditHoldGuard(input.storeCredit, totals.currency)}`,
  )
  const usage = buildUsageStatements({
    results: totals.promotions,
    reservationId: resId,
    customerId: data.cart.customerId,
    email: data.cart.email,
    now,
  })
  const undo: AtomicStatement[] =
    usage.expected === 0
      ? []
      : [
          sqlStatement(sql`DELETE FROM "checkout_reservations" WHERE "public_id" = ${publicId}
            AND (SELECT count(*) FROM "promotion_usage" u WHERE u."reservation_id" = ${resId})
              < ${usage.expected}`),
        ]
  const active = sql`EXISTS (SELECT 1 FROM "checkout_reservations"
    WHERE "public_id" = ${publicId} AND "status" = 'active')`
  // Linked channels come from the cart read, so the reservation stays one round trip.
  const located = new Set(allocation.map((line) => line.locationId))
  const linked = data.stock.flatMap((s) => (located.has(s.locationId) ? (s.channels ?? []) : []))
  const lowStock =
    allocation.length > 0
      ? {
          ...lowStockConfig(ctx.platform.db, data.cart.channelId, now),
          channels: [...new Set([data.cart.channelId, ...linked])],
        }
      : undefined
  const stock =
    allocation.length > 0 ? reserveStatements(allocation, ref, now, active, lowStock) : []

  const stmts = [insert, ...usage.statements, ...undo, ...stock]
  const result = await ctx.platform.atomic(stmts)
  if (!affected(result, 0)) throw await whyNot(ctx.platform, cartData, companyId, input)
  if (undo.length > 0 && affected(result, 1 + usage.statements.length)) {
    throw new CheckoutError(
      "COUPON_EXHAUSTED",
      "coupon is no longer available (limit reached, disabled or expired)",
    )
  }
  return { publicId }
}

/**
 * Extra read round: the company no longer allows the order, cart version changed -> cart,
 * credit now held elsewhere -> conflict; otherwise the stock condition failed.
 */
async function whyNot(
  p: Pick<Platform, "batch">,
  data: CartData,
  companyId: number | null,
  input: Pick<CreateReservationInput, "storeCredit" | "totals">,
): Promise<CheckoutError> {
  const customerId = data.cart.customerId
  if (companyId !== null && customerId !== null) {
    const state = await readOrderCompany(p, customerId, companyId)
    if (!orderCompanyAllowed(state)) {
      return new CheckoutError("COMPANY_ORDER_NOT_ALLOWED", "company cannot place orders")
    }
  }
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "version", "status" FROM "carts" WHERE "id" = ${data.cart.id}`),
  ])
  const row = rows[0]
  if (!row || Number(row.version) !== data.cart.version || row.status !== "active") {
    return new CheckoutError("CART_CHANGED", "cart changed")
  }
  const credit = input.storeCredit
  if (
    credit &&
    credit.amount > 0 &&
    (await availableCredit(p, credit.customerId, input.totals.currency)) < credit.amount
  ) {
    return new CheckoutError("CONFLICT", "insufficient store credit balance")
  }
  return new CheckoutError("INSUFFICIENT_STOCK", "insufficient stock")
}
