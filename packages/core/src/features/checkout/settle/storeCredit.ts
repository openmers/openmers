import { orderAdjustments, storeCreditEntries } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, guardedInsertStatement, type Platform } from "../../../platform"
import { newPublicId } from "../../ids"
import { getBalance } from "../../storeCredit"
import { CheckoutError, type StoreCreditSnapshot } from "../types"
import type { SettleSnapshot } from "./snapshot"

export function creditAmount(snap: Pick<SettleSnapshot, "storeCredit">): number {
  const credit = snap.storeCredit
  return credit && credit.amount > 0 ? credit.amount : 0
}

/** Amount the customer still pays after any store credit on the snapshot. */
export function dueAfterCredit(snap: {
  totals: { gross: number }
  storeCredit: StoreCreditSnapshot | null
}): number {
  return Math.max(0, snap.totals.gross - creditAmount(snap))
}

/** Re-check the balance before placing; the atomic guard catches a race after this read. */
export async function assertCreditAvailable(
  ctx: { platform: Pick<Platform, "batch"> },
  snap: SettleSnapshot,
): Promise<void> {
  const credit = snap.storeCredit
  if (!credit || credit.amount <= 0) return
  if ((await getBalance(ctx.platform, credit.customerId, snap.currency)) < credit.amount) {
    throw new CheckoutError("CONFLICT", "insufficient store credit balance")
  }
}

/** Condition on the order insert: the customer still has at least the applied credit. */
export function creditBalanceGuard(snap: SettleSnapshot): SQL {
  const credit = snap.storeCredit
  if (!credit || credit.amount <= 0) return sql`1 = 1`
  return sql`(SELECT coalesce(sum("amount"), 0) FROM "store_credit_entries"
    WHERE "customer_id" = ${credit.customerId} AND "currency" = ${snap.currency}) >= ${credit.amount}`
}

/** Store credit order line (discount-like adjustment) and its ledger spend, bound to the winner. */
export function creditStatements(
  snap: SettleSnapshot,
  orderId: SQL,
  orderNumber: SQL,
  won: SQL,
  channelId: number,
  now: number,
): AtomicStatement[] {
  const credit = snap.storeCredit
  if (!credit || credit.amount <= 0) return []
  return [
    guardedInsertStatement(
      orderAdjustments,
      {
        orderId,
        orderLineId: null,
        source: "manual",
        promotionId: null,
        amount: credit.amount,
        target: "order",
        description: "Store credit",
      },
      won,
    ),
    guardedInsertStatement(
      storeCreditEntries,
      {
        publicId: newPublicId("scr_"),
        channelId,
        customerId: credit.customerId,
        amount: -credit.amount,
        currency: snap.currency,
        reason: sql`'Order ' || ${orderNumber}`,
        orderId,
        createdBy: null,
        createdAt: now,
      },
      won,
    ),
  ]
}
