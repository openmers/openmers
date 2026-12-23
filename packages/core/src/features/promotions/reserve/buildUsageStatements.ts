import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"

export type UsageInput = {
  /** `applyPromotions` results; only `effective` ones consume the counter. */
  results: readonly { promotionId: number; effective: boolean; codeId?: number }[]
  /** The reservation written in the same `atomic()`: its id or a subquery yielding the id. */
  reservationId: number | SQL
  /** Counted together with `email`; with neither, a per-customer-limited promotion fails the guard. */
  customerId: number | null
  /** Buyer e-mail (guest checkout); falls back to the customer's normalized e-mail. */
  email?: string | null
  now: number
}

export type UsageStatements = {
  /** `[INSERT promotion_usage, UPDATE promotions]`; empty if there is no effective promotion. */
  statements: AtomicStatement[]
  /** Number of rows the first statement must hit (the number of effective promotions). */
  expected: number
  /** The same "all limits hold" condition for the caller's own conditional rows. */
  guard: SQL
}

function assertId(value: number, what: string): void {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new Error(`${what} must be a positive integer`)
}

/** One-time codes of the effective promotions, as `[promotion id, code id]` pairs. */
function spentCodes(results: UsageInput["results"]) {
  const pairs = results.flatMap((r) => (r.effective && r.codeId ? [[r.promotionId, r.codeId]] : []))
  if (pairs.length === 0) return { idFor: () => sql`NULL`, taken: sql`0 = 1` }
  const list = sql`json_each(${JSON.stringify(pairs)})`
  const codeId = sql`json_extract("value", '$[1]')`
  return {
    /** The code of the promotion in row `alias`; none when another order already holds it. */
    idFor: (alias: string) => sql`(SELECT ${codeId} FROM ${list}
      WHERE json_extract("value", '$[0]') = ${sql.raw(alias)}."id"
        AND NOT EXISTS (SELECT 1 FROM "promotion_usage" h WHERE h."code_id" = ${codeId}))`,
    taken: sql`EXISTS (SELECT 1 FROM "promotion_usage" h
      WHERE h."code_id" IN (SELECT ${codeId} FROM ${list}))`,
  }
}

/**
 * Usage statements for the reservation `atomic()` (08-promosyon §3, 02-ticaret `promotion_usage`).
 * **All or nothing, without throwing** (same pattern as stock reservation): `G` combines the condition of all
 * effective promotions (reservation `active`, promotion still `enabled` and inside its
 * `starts_at`/`ends_at` window at `now`, `usage_limit IS NULL OR used < usage_limit`,
 * per-customer limit) into a single subquery not tied to the outer row; `INSERT ... SELECT ...
 * WHERE G` is evaluated once and writes either one row per promotion or none. Then
 * `used + 1` only increments on promotions that have a usage row for this reservation: if the first statement wrote 0 rows
 * the second writes 0 too. A second call for the same reservation hits the unique `(promotion_id,
 * reservation_id)` index and the whole `atomic()` is rolled back (no double counting).
 *
 * Per-customer limit: `count(promotion_usage WHERE customer_id OR email) < per_customer_limit`, inside the same
 * `G` (02-ticaret decision). Counted rows are open reservations + those turned into orders;
 * a released reservation's row is deleted, so it is not counted.
 *
 * One-time code: spent while a usage row names it, so a release or a cancel frees it by itself.
 */
export function buildUsageStatements(input: UsageInput): UsageStatements {
  const ids = [...new Set(input.results.filter((r) => r.effective).map((r) => r.promotionId))]
  ids.forEach((id) => {
    assertId(id, "promotion id")
  })
  if (typeof input.reservationId === "number") assertId(input.reservationId, "reservation id")
  if (input.customerId !== null) assertId(input.customerId, "customer id")
  if (ids.length === 0) return { statements: [], expected: 0, guard: sql`1 = 1` }

  const idSet = sql`(SELECT CAST("value" AS INTEGER) FROM json_each(${JSON.stringify(ids)}))`
  const res = input.reservationId
  const customer = input.customerId
  // Same normalization as `customers.email_normalized`, so guest and signed-in uses share one count.
  const given = input.email?.normalize("NFC").trim().toLowerCase() || null
  const email =
    customer === null
      ? sql`${given}`
      : sql`COALESCE(${given}, (SELECT "email_normalized" FROM "customers" WHERE "id" = ${customer}))`
  const perCustomer =
    customer === null && given === null
      ? // No identity to count against: only promotions without a per-customer limit pass.
        sql`g."per_customer_limit" IS NULL`
      : sql`(g."per_customer_limit" IS NULL OR (SELECT count(*) FROM "promotion_usage" u
          WHERE u."promotion_id" = g."id" AND (u."customer_id" = ${customer} OR u."email" = ${email}))
          < g."per_customer_limit")`
  const codes = spentCodes(input.results)
  // The id list travels as one JSON parameter and is expanded with `json_each`, so the guard and both
  // statements stay far below D1's 100-bound-parameter limit even with many effective promotions.
  const guard = sql`EXISTS (SELECT 1 FROM "checkout_reservations" r
      WHERE r."id" = ${res} AND r."status" = 'active')
    AND (SELECT count(*) FROM "promotions" g WHERE g."id" IN ${idSet} AND g."enabled" = 1
      AND (g."starts_at" IS NULL OR g."starts_at" <= ${input.now})
      AND (g."ends_at" IS NULL OR g."ends_at" > ${input.now})
      AND (g."usage_limit" IS NULL OR g."used" < g."usage_limit") AND ${perCustomer}) = ${ids.length}
    AND NOT ${codes.taken}`

  const insert = sqlStatement(sql`INSERT INTO "promotion_usage"
      ("promotion_id", "customer_id", "email", "reservation_id", "code_id", "created_at")
      SELECT src."id", ${customer}, ${email}, ${res}, ${codes.idFor("src")}, ${input.now} FROM "promotions" src
      WHERE src."id" IN ${idSet} AND ${guard}`)
  const update = sqlStatement(sql`UPDATE "promotions" SET "used" = "used" + 1
      WHERE "id" IN ${idSet} AND EXISTS (SELECT 1 FROM "promotion_usage" u
        WHERE u."promotion_id" = "promotions"."id" AND u."reservation_id" = ${res})`)
  return { statements: [insert, update], expected: ids.length, guard }
}

export type LateUsageInput = {
  results: UsageInput["results"]
  reservationId: number
  orderId: SQL
  customerId: number
  /** Rows are written only when this holds (the settlement that won its race). */
  when: SQL
  now: number
}

export type LateUsage = {
  /** `[UPDATE promotions, INSERT promotion_usage]`; must run after `exceeded` was read. */
  statements: AtomicStatement[]
  /** True when re-recording pushes a promotion past its usage or per-customer limit. */
  exceeded: SQL
}

/**
 * Payment after release: the release returned the usage, yet the order keeps the snapshot
 * discount, so the usage is recorded again under the order. Only promotions without a row for the
 * reservation are touched, so a repeat run is a no-op. Limits do not block it (the payment is
 * already captured); `exceeded` lets the caller flag the order for review instead.
 */
export function buildLateUsageStatements(input: LateUsageInput): LateUsage {
  const ids = [...new Set(input.results.filter((r) => r.effective).map((r) => r.promotionId))]
  ids.forEach((id) => {
    assertId(id, "promotion id")
  })
  assertId(input.reservationId, "reservation id")
  assertId(input.customerId, "customer id")
  if (ids.length === 0) return { statements: [], exceeded: sql`0 = 1` }

  const idSet = sql`(SELECT CAST("value" AS INTEGER) FROM json_each(${JSON.stringify(ids)}))`
  const res = input.reservationId
  const customer = input.customerId
  const email = sql`(SELECT "email_normalized" FROM "customers" WHERE "id" = ${customer})`
  const codes = spentCodes(input.results)
  const missing = (alias: string) => sql`NOT EXISTS (SELECT 1 FROM "promotion_usage" u
    WHERE u."promotion_id" = ${sql.raw(alias)}."id" AND u."reservation_id" = ${res})`
  const exceeded = sql`EXISTS (SELECT 1 FROM "promotions" g WHERE g."id" IN ${idSet}
    AND ${missing("g")} AND ((g."usage_limit" IS NOT NULL AND g."used" >= g."usage_limit")
      OR (g."per_customer_limit" IS NOT NULL AND (SELECT count(*) FROM "promotion_usage" u
        WHERE u."promotion_id" = g."id" AND (u."customer_id" = ${customer} OR u."email" = ${email}))
        >= g."per_customer_limit") OR ${codes.taken}))`
  // The counter goes first: both statements read the same "no row yet" state.
  const update = sqlStatement(sql`UPDATE "promotions" SET "used" = "used" + 1
    WHERE "id" IN ${idSet} AND ${missing('"promotions"')} AND ${input.when}`)
  const insert = sqlStatement(sql`INSERT INTO "promotion_usage"
      ("promotion_id", "customer_id", "email", "reservation_id", "order_id", "code_id", "created_at")
      SELECT src."id", ${customer}, ${email}, ${res}, ${input.orderId}, ${codes.idFor("src")}, ${input.now}
      FROM "promotions" src WHERE src."id" IN ${idSet} AND ${missing("src")} AND ${input.when}`)
  return { statements: [update, insert], exceeded }
}

/**
 * Inverse statements on release: `used − 1` only on promotions with a usage row for this reservation (not
 * turned into an order), then the rows are deleted. A second release has no effect (no rows left).
 */
export function buildReleaseUsageStatements(reservationId: number | SQL): AtomicStatement[] {
  if (typeof reservationId === "number") assertId(reservationId, "reservation id")
  const mine = sql`"promotion_usage" u WHERE u."reservation_id" = ${reservationId}
    AND u."order_id" IS NULL`
  return [
    sqlStatement(sql`UPDATE "promotions" SET "used" = "used" - 1
      WHERE "id" IN (SELECT u."promotion_id" FROM ${mine})`),
    sqlStatement(sql`DELETE FROM "promotion_usage" WHERE "id" IN (SELECT u."id" FROM ${mine})`),
  ]
}

/**
 * Inverse statements on order cancel: `used − 1` (never below 0) on every promotion the order
 * consumed, then its usage rows are deleted, both only when `when` holds (the cancel that won).
 * A repeat cancel finds no rows left, so it changes nothing.
 */
export function buildOrderCancelUsageStatements(orderId: number, when: SQL): AtomicStatement[] {
  assertId(orderId, "order id")
  return [
    sqlStatement(sql`UPDATE "promotions" SET "used" = "used" - 1 WHERE "used" > 0
      AND "id" IN (SELECT u."promotion_id" FROM "promotion_usage" u WHERE u."order_id" = ${orderId})
      AND ${when}`),
    sqlStatement(sql`DELETE FROM "promotion_usage" WHERE "order_id" = ${orderId} AND ${when}`),
  ]
}
