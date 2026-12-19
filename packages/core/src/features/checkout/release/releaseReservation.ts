import { type SQL, sql } from "drizzle-orm"
import { parseJsonOr } from "../../../lib/json"
import { type AtomicStatement, affected, type Platform, sqlStatement } from "../../../platform"
import { buildReleaseUsageStatements } from "../../promotions"
import { releaseStatements, type StockLine } from "../../stock"
import { CheckoutError, OPEN_RESERVATION_STATUSES } from "../types"

export type ReleaseStatus = "released" | "expired" | "failed"

/**
 * Releases a reservation (05-sepet §4) in one `atomic()`: status changes only from
 * `active`/`payment_pending`; stock and promotion reversals are bound to "reservation is now in
 * `status`" (if a concurrent settlement made it `settled`, stock and coupon are not returned). A
 * second release is a no-op: the status guard fails and stock already has a release movement.
 * Returns whether this call released it.
 */
export async function releaseReservation(
  ctx: { platform: Pick<Platform, "atomic" | "batch">; now: number },
  input: { reservationPublicId: string; status?: ReleaseStatus },
): Promise<boolean> {
  const to = input.status ?? "released"
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "id", "status", "snapshot" FROM "checkout_reservations"
      WHERE "public_id" = ${input.reservationPublicId}`),
  ])
  const row = rows[0]
  if (!row) throw new CheckoutError("NOT_FOUND", "reservation not found")
  if (!(OPEN_RESERVATION_STATUSES as readonly unknown[]).includes(row.status)) return false
  const stmts = releaseReservationStatements(
    { id: Number(row.id), snapshot: row.snapshot },
    ctx.now,
    { to },
  )
  const result = await ctx.platform.atomic(stmts)
  return affected(result, 0)
}

/**
 * The release write itself: the status flips from an open status to `to` (and only when `when`
 * holds); stock and coupon reversals are bound to "reservation is now in `to`". Also used by
 * customer erasure inside its own batch.
 */
export function releaseReservationStatements(
  reservation: { id: number; snapshot: unknown },
  now: number,
  opts: { to?: ReleaseStatus; when?: SQL } = {},
): AtomicStatement[] {
  const to = opts.to ?? "released"
  const id = reservation.id
  const raw = reservation.snapshot
  // a corrupt snapshot releases no stock instead of failing the whole batch
  const snapshot = (typeof raw === "string" ? parseJsonOr(raw, null) : raw) as {
    allocation?: StockLine[]
  }
  const allocation = snapshot?.allocation ?? []
  const open = sql.join(
    OPEN_RESERVATION_STATUSES.map((s) => sql`${s}`),
    sql`, `,
  )
  // `NULL` unless status is `to`: no usage row matches, reversals stay no-ops
  const mine = sql`(SELECT "id" FROM "checkout_reservations" WHERE "id" = ${id}
    AND "status" = ${to})`
  return [
    sqlStatement(sql`UPDATE "checkout_reservations" SET "status" = ${to}, "updated_at" = ${now}
      WHERE "id" = ${id} AND "status" IN (${open})${opts.when ? sql` AND ${opts.when}` : sql``}`),
    ...(allocation.length > 0
      ? releaseStatements(allocation, { type: "reservation", id }, now, sql`${mine} IS NOT NULL`)
      : []),
    ...buildReleaseUsageStatements(mine),
  ]
}
