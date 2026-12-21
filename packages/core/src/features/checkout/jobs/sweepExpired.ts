import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { releaseReservation } from "../release/releaseReservation"
import { OPEN_RESERVATION_STATUSES } from "../types"

export type SweepInput = {
  /** Methods whose local `expires_at` is authoritative (manual: bank transfer). */
  methodIds: readonly number[]
  limit?: number
}

const open = () =>
  sql.join(
    OPEN_RESERVATION_STATUSES.map((s) => sql`${s}`),
    sql`, `,
  )

/** Keyset position after the last row a run already tried. */
export type SweepCursor = { expiresAt: number; publicId: string }

/** Expired open reservations of the given methods (`checkout_reservations_open_idx`). */
export function expiredQuery(now: number, input: SweepInput, after?: SweepCursor) {
  const ids = sql.join(
    input.methodIds.map((id) => sql`${id}`),
    sql`, `,
  )
  const past = after
    ? sql` AND ("expires_at" > ${after.expiresAt} OR ("expires_at" = ${after.expiresAt} AND "public_id" > ${after.publicId}))`
    : sql``
  return sqlStatement(sql`SELECT "public_id", "expires_at" FROM "checkout_reservations"
    WHERE "status" IN (${open()}) AND "expires_at" <= ${now} AND "payment_method_id" IN (${ids})${past}
    ORDER BY "expires_at", "public_id" LIMIT ${input.limit ?? 100}`)
}

/** Pages per run; bounds the scan when most expired rows keep failing. */
const MAX_PAGES = 10

/**
 * Sweep (05-sepet §4): releases expired reservations of manual methods as `expired`, stock and
 * coupon usage returned. Hosted payment pages are never swept here (only a verified webhook or
 * reconciliation releases them). Each release is its own conditional `atomic()`, so a concurrent
 * settlement wins cleanly. Failing rows are paged past (keyset on `expires_at, public_id`) so up to
 * `limit` other rows are still handled; they are retried on the next run. Returns how many released.
 */
export async function sweepExpired(
  ctx: { platform: Pick<Platform, "atomic" | "batch">; now: number },
  input: SweepInput,
): Promise<number> {
  if (input.methodIds.length === 0) return 0
  const limit = input.limit ?? 100
  let released = 0
  let handled = 0
  let after: SweepCursor | undefined
  for (let page = 0; page < MAX_PAGES && handled < limit; page++) {
    const [rows = []] = await ctx.platform.batch([
      expiredQuery(ctx.now, { ...input, limit }, after),
    ])
    for (const r of rows) {
      if (handled >= limit) break
      const reservationPublicId = String(r.public_id)
      after = { expiresAt: Number(r.expires_at), publicId: reservationPublicId }
      // one broken reservation (bad snapshot, failed write) must not block the later ones
      try {
        if (await releaseReservation(ctx, { reservationPublicId, status: "expired" })) released++
        handled++
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        console.warn(
          `[checkout.sweep_expired] skipped reservation ${reservationPublicId}: ${reason}`,
        )
      }
    }
    if (rows.length < limit) break
  }
  return released
}
