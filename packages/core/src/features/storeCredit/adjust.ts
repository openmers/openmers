import { storeCreditEntries } from "@openmers/db"
import { sql } from "drizzle-orm"
import { ANONYMOUS_ACTOR, type CtxActor } from "../../ctx"
import { guardedInsertStatement, type Platform, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { getBalance } from "./read"
import { StoreCreditError } from "./types"

export const STORE_CREDIT_REASON_MAX = 200

export type AdjustStoreCreditInput = {
  /** Customer public id (`cus_...`), visible through the request channel. */
  customerId: string
  channelId: number
  currency: string
  /** Minor units, signed; positive grants credit, negative spends or adjusts down. */
  amount: number
  reason: string
  orderId?: number | null
  now?: number
  requestId?: string
  actor?: CtxActor
}

export type AdjustStoreCreditResult = {
  balance: number
  entry: {
    id: number
    publicId: string
    amount: number
    currency: string
    reason: string
    orderId: number | null
    createdBy: number | null
    createdAt: number
  }
}

function normalizeReason(reason: string): string {
  const trimmed = reason.trim()
  if (trimmed.length < 1 || trimmed.length > STORE_CREDIT_REASON_MAX) {
    throw new StoreCreditError("INVALID_INPUT", "reason must be 1..200 characters")
  }
  return trimmed
}

/**
 * Appends one signed ledger entry and an audit row in one `atomic()`. Refuses a zero amount and any
 * result that would leave the balance negative. The customer must belong to the active channel.
 */
export async function adjustStoreCredit(
  platform: Pick<Platform, "atomic" | "batch" | "db">,
  input: AdjustStoreCreditInput,
): Promise<AdjustStoreCreditResult> {
  if (!Number.isInteger(input.amount) || input.amount === 0) {
    throw new StoreCreditError("INVALID_INPUT", "amount must be a non-zero integer")
  }
  const reason = normalizeReason(input.reason)
  const now = input.now ?? Date.now()
  const actor = input.actor ?? ANONYMOUS_ACTOR

  const [customerRows = []] = await platform.batch([
    sqlStatement(sql`SELECT c."id", c."public_id", c."state" FROM "customers" c
      WHERE c."public_id" = ${input.customerId}
        AND EXISTS (SELECT 1 FROM "customer_channels" cc
          WHERE cc."customer_id" = c."id" AND cc."channel_id" = ${input.channelId})`),
  ])
  const customer = customerRows[0]
  if (!customer) throw new StoreCreditError("NOT_FOUND", "customer not found")
  if (String(customer.state) === "anonymized") {
    throw new StoreCreditError("CONFLICT", "customer is anonymized")
  }
  const customerId = Number(customer.id)

  const current = await getBalance(platform, customerId, input.currency)
  const balance = current + input.amount
  if (balance < 0) {
    throw new StoreCreditError("CONFLICT", "store credit balance cannot go negative")
  }

  const publicId = newPublicId(PUBLIC_ID_PREFIXES.store_credit_entries)
  const createdBy = actor.type === "admin" ? (actor.id ?? null) : null
  const guard = sql`COALESCE((SELECT SUM("amount") FROM "store_credit_entries"
      WHERE "customer_id" = ${customerId} AND "currency" = ${input.currency}), 0) + ${input.amount} >= 0`
  const auditGuard = sql`EXISTS (SELECT 1 FROM "store_credit_entries" WHERE "public_id" = ${publicId})`
  await platform.atomic([
    guardedInsertStatement(
      storeCreditEntries,
      {
        publicId,
        channelId: input.channelId,
        customerId,
        amount: input.amount,
        currency: input.currency,
        reason,
        orderId: input.orderId ?? null,
        createdBy,
        createdAt: now,
      },
      guard,
    ),
    auditStatement(
      platform.db,
      {
        actor: auditActorOf(actor),
        action: "customers:credit.adjust",
        entityType: "customer",
        entityPublicId: input.customerId,
        channelId: input.channelId,
        after: { entry: publicId, amount: input.amount, reason, balance },
        requestId: input.requestId,
      },
      now,
      auditGuard,
    ),
  ])

  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT "id" FROM "store_credit_entries" WHERE "public_id" = ${publicId}`),
  ])
  if (!rows[0]) {
    throw new StoreCreditError("CONFLICT", "store credit balance cannot go negative")
  }
  const id = Number(rows[0].id)
  return {
    balance,
    entry: {
      id,
      publicId,
      amount: input.amount,
      currency: input.currency,
      reason,
      orderId: input.orderId ?? null,
      createdBy,
      createdAt: now,
    },
  }
}
