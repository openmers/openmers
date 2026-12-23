import { storeCreditEntries } from "@openmers/db"
import { sql } from "drizzle-orm"
import { ANONYMOUS_ACTOR, type CtxActor } from "../../ctx"
import { affected, guardedInsertStatement, type Platform, sqlStatement } from "../../platform"
import { auditActorOf } from "../customers/account/auditActor"
import { newPublicId, PUBLIC_ID_PREFIXES, parsePublicId } from "../ids"
import { enqueueStatement } from "../outbox"
import { balanceAuditStatement } from "./balanceAudit"

export const ORDER_CREDIT_RESTORE_REASONS = ["Order cancelled", "Order refunded"] as const
export type OrderCreditRestoreReason = (typeof ORDER_CREDIT_RESTORE_REASONS)[number]

export type RestoreOrderCreditInput = {
  orderId: number
  reason: OrderCreditRestoreReason
  /** Most credit this call may restore; omitted restores whatever remains up to the spent amount. */
  cap?: number
  /** The refund or return this restore belongs to: each restores once; without it, once per reason. */
  refundPublicId?: string
  now: number
  actor?: CtxActor
  requestId?: string
}

export type RestoreOrderCreditResult = { restored: number; entryPublicId: string | null }

/**
 * Returns store credit spent on an order to the customer. Idempotent per refund (`refundPublicId`)
 * or else per order + reason: a replay is a no-op, and the total restored across refunds and
 * reasons never exceeds the credit spent on the order. Writes the ledger entry and an audit row in one `atomic()`.
 */
export async function restoreOrderCredit(
  platform: Pick<Platform, "atomic" | "batch" | "db">,
  input: RestoreOrderCreditInput,
  attempt = 1,
): Promise<RestoreOrderCreditResult> {
  // The entry id is derived from the refund or return id, so a replay finds its own entry.
  const refundBody = input.refundPublicId ? parsePublicId(input.refundPublicId)?.body : undefined
  const publicId = refundBody
    ? `${PUBLIC_ID_PREFIXES.store_credit_entries}${refundBody}`
    : newPublicId(PUBLIC_ID_PREFIXES.store_credit_entries)
  const once = refundBody
    ? sql`e."public_id" = ${publicId}`
    : sql`e."order_id" = ${input.orderId} AND e."reason" = ${input.reason}`
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT o."channel_id", o."public_id" AS "order_public_id", c."public_id" AS "customer_public_id",
        s."customer_id", s."currency", s."spent",
        (SELECT coalesce(sum(e."amount"), 0) FROM "store_credit_entries" e
          WHERE e."order_id" = o."id"
            AND e."reason" IN (${ORDER_CREDIT_RESTORE_REASONS[0]}, ${ORDER_CREDIT_RESTORE_REASONS[1]})) AS "restored",
        EXISTS (SELECT 1 FROM "store_credit_entries" e WHERE ${once}) AS "has_reason"
      FROM "orders" o
      JOIN (SELECT "customer_id", "channel_id", "currency", sum(-"amount") AS "spent"
        FROM "store_credit_entries" WHERE "order_id" = ${input.orderId} AND "amount" < 0
        GROUP BY "customer_id", "channel_id", "currency") s
      JOIN "customers" c ON c."id" = s."customer_id"
      WHERE o."id" = ${input.orderId}
      ORDER BY s."spent" DESC LIMIT 1`),
  ])
  const row = rows[0]
  if (!row || Number(row.has_reason) === 1) return { restored: 0, entryPublicId: null }
  const spent = Number(row.spent)
  const restored = Number(row.restored)
  const remaining = spent - restored
  const amount = Math.min(remaining, input.cap ?? remaining)
  if (!Number.isSafeInteger(amount) || amount <= 0) return { restored: 0, entryPublicId: null }

  const now = input.now
  const actor = input.actor ?? ANONYMOUS_ACTOR
  const createdBy = actor.type === "admin" ? (actor.id ?? null) : null
  const guard = sql`NOT EXISTS (SELECT 1 FROM "store_credit_entries" e WHERE ${once})
    AND (SELECT coalesce(sum(e."amount"), 0) FROM "store_credit_entries" e
      WHERE e."order_id" = ${input.orderId}
        AND e."reason" IN (${ORDER_CREDIT_RESTORE_REASONS[0]}, ${ORDER_CREDIT_RESTORE_REASONS[1]})) + ${amount}
      <= (SELECT coalesce(sum(-e."amount"), 0) FROM "store_credit_entries" e
        WHERE e."order_id" = ${input.orderId} AND e."amount" < 0)`

  const auditGuard = sql`EXISTS (SELECT 1 FROM "store_credit_entries" WHERE "public_id" = ${publicId})`
  const result = await platform.atomic([
    guardedInsertStatement(
      storeCreditEntries,
      {
        publicId,
        channelId: Number(row.channel_id),
        customerId: Number(row.customer_id),
        amount,
        currency: String(row.currency),
        reason: input.reason,
        orderId: input.orderId,
        createdBy,
        createdAt: now,
      },
      guard,
    ),
    balanceAuditStatement(
      {
        actor: auditActorOf(actor),
        action: "customers:credit.adjust",
        entityType: "customer",
        entityPublicId: String(row.customer_public_id),
        channelId: Number(row.channel_id),
        after: {
          entry: publicId,
          amount,
          reason: input.reason,
        },
        requestId: input.requestId,
      },
      now,
      auditGuard,
      { customerId: Number(row.customer_id), currency: String(row.currency) },
    ),
    // a cancelled order leaves the reports as a whole; only a refund is booked on its own day
    ...(input.reason === "Order refunded"
      ? [
          enqueueStatement(
            platform.db,
            {
              kind: "event",
              event: "order.credit_refunded",
              payload: { order: String(row.order_public_id) },
            },
            now,
            auditGuard,
          ),
        ]
      : []),
  ])
  if (affected(result, 0)) return { restored: amount, entryPublicId: publicId }
  // A concurrent restore moved the total; re-read so this one still gets what is left.
  return attempt < 3
    ? restoreOrderCredit(platform, input, attempt + 1)
    : { restored: 0, entryPublicId: null }
}
