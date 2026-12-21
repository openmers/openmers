import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { OPEN_RESERVATION_STATUSES } from "../../checkout/types"

/** A manual-transfer reservation still waiting for its bank transfer. */
export type PendingTransfer = {
  /** Reservation public id; also the reference the customer writes on the transfer. */
  id: string
  /** Order settled from this reservation, when settlement already ran. */
  orderId: string | null
  number: string | null
  email: string | null
  amount: number
  currency: string
  created: number
  expires: number
}

export type ListPendingTransfersInput = {
  channelId: number
  /** Manual methods that wait for money (`bankTransfer`); cash on delivery is excluded. */
  methodIds: readonly number[]
  /** Subquery of the reservation ids the caller may see (a record policy); absent means all. */
  reservationIds?: SQL
  limit?: number
}

/**
 * Open reservations of the channel's manual transfer methods, newest first. Admin reads only; the
 * amount, currency and email come from the reservation snapshot the customer checked out with.
 */
export async function listPendingTransfers(
  p: Pick<Platform, "batch">,
  input: ListPendingTransfersInput,
): Promise<PendingTransfer[]> {
  if (input.methodIds.length === 0) return []
  const statuses = sql.join(
    OPEN_RESERVATION_STATUSES.map((s) => sql`${s}`),
    sql`, `,
  )
  const ids = sql.join(
    input.methodIds.map((id) => sql`${id}`),
    sql`, `,
  )
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "checkout_reservations"."public_id", "order"."public_id" AS "order_public_id",
        "order"."number", "checkout_reservations"."expires_at",
        "checkout_reservations"."created_at",
        json_extract("checkout_reservations"."snapshot", '$.email') AS "email",
        json_extract("checkout_reservations"."snapshot", '$.totals.gross') AS "gross",
        json_extract("checkout_reservations"."snapshot", '$.storeCredit.amount') AS "credit",
        json_extract("checkout_reservations"."snapshot", '$.currency') AS "currency"
      FROM "checkout_reservations"
      LEFT JOIN "orders" AS "order" ON "order"."reservation_id" = "checkout_reservations"."id"
      WHERE "checkout_reservations"."channel_id" = ${input.channelId}
        AND "checkout_reservations"."status" IN (${statuses})
        AND "checkout_reservations"."payment_method_id" IN (${ids})
        AND ${input.reservationIds ? sql`"checkout_reservations"."id" IN ${input.reservationIds}` : sql`1 = 1`}
      ORDER BY "checkout_reservations"."created_at" DESC,
        "checkout_reservations"."public_id" DESC
      LIMIT ${input.limit ?? 100}`),
  ])
  return rows.map((row) => ({
    id: String(row.public_id),
    orderId: row.order_public_id == null ? null : String(row.order_public_id),
    number: row.number == null ? null : String(row.number),
    email: row.email == null ? null : String(row.email),
    // what the customer still transfers, matching the amount confirm settles
    amount: Math.max(0, Number(row.gross) - Math.max(0, Number(row.credit ?? 0))),
    currency: String(row.currency),
    created: Number(row.created_at),
    expires: Number(row.expires_at),
  }))
}
