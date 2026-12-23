import { type SQL, sql } from "drizzle-orm"
import type { AtomicStatement, Platform } from "../../../platform"
import { sqlStatement } from "../../../platform"
import { CustomerError } from "../types"
import { checkAnonymizePreconditions } from "./anonymizePreconditions"

/**
 * Builds the checkout release write for one reservation (checkout's `releaseReservationStatements`),
 * bound to `when`. Injected by the caller: customers may not import checkout.
 */
export type ReservationReleaser = (
  reservation: { id: number; snapshot: unknown },
  now: number,
  opts: { when: SQL },
) => AtomicStatement[]

export type ErasurePerson = {
  customerId: number
  email: string
  now: number
  release?: ReservationReleaser
}

type Releasable = { id: number; snapshot: unknown }

/** The person's reservations: by snapshot customer id, or guest ones by e-mail (case-insensitive). */
function ownedBy(customerId: number, email: string): SQL {
  return sql`(json_extract(r."snapshot", '$.customerId') = ${customerId}
    OR (json_extract(r."snapshot", '$.customerId') IS NULL
      AND lower(json_extract(r."snapshot", '$.email')) = lower(${email})))`
}

/**
 * Money may still arrive: the provider reported the payment as started (`payment_pending`), the
 * hold is still running (hosted page open, bank transfer awaited) or a manual payment is pending.
 * Without a releaser every open reservation counts, since none can be released.
 */
export function moneyMayArrive(now: number, canRelease: boolean): SQL {
  if (!canRelease) return sql`r."status" IN ('active', 'payment_pending')`
  return sql`(r."status" = 'payment_pending' OR (r."status" = 'active' AND (r."expires_at" > ${now}
    OR EXISTS (SELECT 1 FROM "pending_payments" pp
      WHERE pp."reservation_id" = r."id" AND pp."state" = 'pending'))))`
}

/**
 * Refuses the erasure (`ANONYMIZE_BLOCKED`) on open orders, open returns or a reservation where
 * money may still arrive. Otherwise returns the batch guard (a payment that started after this
 * check stops the customer update) and the reservation statements to add to the batch.
 */
export async function assertAnonymizable(
  platform: Platform,
  person: ErasurePerson,
): Promise<{ guard: SQL; statements: (erased: SQL) => AtomicStatement[] }> {
  const { customerId, email, now, release } = person
  const owned = ownedBy(customerId, email)
  const mayArrive = moneyMayArrive(now, release !== undefined)
  const pre = await checkAnonymizePreconditions(platform, customerId)
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT r."id", r."snapshot",
        CASE WHEN ${mayArrive} THEN 1 ELSE 0 END AS "blocking"
      FROM "checkout_reservations" r
      WHERE r."status" IN ('active', 'payment_pending') AND ${owned}`),
  ])
  const pendingPayments = rows.filter((row) => Number(row.blocking) === 1).length
  const blockers =
    pendingPayments > 0 ? [...pre.blockers, "pending_payments" as const] : pre.blockers
  if (blockers.length > 0) {
    const { openOrders, openReturns } = pre
    throw new CustomerError("ANONYMIZE_BLOCKED", `customer cannot be anonymized: ${blockers}`, {
      blockers,
      openOrders,
      openReturns,
      pendingPayments,
    })
  }
  const releasable = rows.map((row) => ({ id: Number(row.id), snapshot: row.snapshot }))
  return {
    guard: sql`NOT EXISTS (SELECT 1 FROM "checkout_reservations" r WHERE ${owned} AND ${mayArrive})`,
    statements: (erased) =>
      reservationErasureStatements(customerId, email, releasable, release, erased, now),
  }
}

/**
 * Erasure statements for reservations, each gated by `erased`: releasable ones are released
 * through checkout's release write (stock and coupon usage given back), then every closed
 * reservation of the person loses the e-mail, addresses, checkout note and app fields from its snapshot.
 * `customerId` stays (late settlement needs a customer to record a payment that still arrives,
 * the return page and admin scoping check ownership by it; it points at the anonymized row) and
 * so do lines, allocation (order cancellation releases it) and legal approvals.
 */
function reservationErasureStatements(
  customerId: number,
  email: string,
  releasable: Releasable[],
  release: ReservationReleaser | undefined,
  erased: SQL,
  now: number,
): AtomicStatement[] {
  return [
    ...(release ? releasable.flatMap((r) => release(r, now, { when: erased })) : []),
    sqlStatement(sql`UPDATE "checkout_reservations" AS r SET "snapshot" = json_set(r."snapshot",
        '$.email', NULL, '$.customerNote', NULL, '$.appFields', json('[]'),
        '$.addresses', json_object('shipping', NULL, 'billing', NULL))
      WHERE r."status" IN ('settled', 'released', 'expired', 'failed')
        AND ${ownedBy(customerId, email)} AND ${erased}`),
  ]
}
