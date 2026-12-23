import { stockLevels } from "@openmers/db"
import { sql } from "drizzle-orm"
import { lineStock } from "../../../lib/setParts"
import type { Platform } from "../../../platform"

/** Position of the last level checked; feed it back as `cursor` on the next tick. */
export type AuditReservedCursor = { variantId: number; locationId: number }

export type AuditReservedInput = {
  /** Continue after this `(variant, location)` pair (exclusive). */
  cursor?: AuditReservedCursor
  /** Levels per call; default and maximum 100. */
  limit?: number
}

/** One read-only finding: what the counter says versus what the ledger says. */
export type StockDrift = {
  variantId: number
  locationId: number
  kind: "reserved" | "on_hand"
  stored: number
  expected: number
}

export type AuditReservedResult = {
  checked: number
  drifts: StockDrift[]
  /** `null` when every level has been visited. */
  nextCursor: AuditReservedCursor | null
}

const DEFAULT_LIMIT = 100
const MAX_LIMIT = 100

/**
 * Open reservation quantities, in base units. The allocation is a JSON array of
 * `{ variantId, locationId, quantity }` written by checkout; a released/expired/settled
 * reservation no longer owns stock, so only `active`/`payment_pending` count.
 */
function openReservedSql() {
  return sql<number>`(
    SELECT coalesce(sum(json_extract(a."value", '$.quantity')), 0)
    FROM "checkout_reservations" r, json_each(r."snapshot", '$.allocation') a
    WHERE r."status" IN ('active', 'payment_pending')
      AND json_extract(a."value", '$.variantId') = ${stockLevels.variantId}
      AND json_extract(a."value", '$.locationId') = ${stockLevels.locationId}
  )`
}

/**
 * Order lines that still hold a reservation: ordered stock units minus units on shipments, which take
 * their stock when they are created (a cancelled one gives it back). A cancelled order or an order created with `stock_exception` holds no
 * reservation. `lineStock` maps packs to their base variant and sets to their components, in base
 * units, so the result matches the `reserved` counter.
 */
function unshippedSql() {
  return sql<number>`(
    SELECT coalesce(sum(max(${lineStock.units} - coalesce((
      SELECT sum(CASE WHEN l."stock_sources" IS NULL
        THEN fl."quantity" * ${lineStock.units} / l."quantity"
        ELSE (SELECT coalesce(sum(json_extract(x."value", '$.units')), 0)
          FROM json_each(fl."stock_sources") x
          WHERE json_extract(x."value", '$.variantId') = ${stockLevels.variantId}
            AND json_extract(x."value", '$.locationId') = ${stockLevels.locationId}) END)
      FROM "fulfillment_lines" fl
      JOIN "fulfillments" f ON f."id" = fl."fulfillment_id"
      WHERE fl."order_line_id" = l."id" AND f."state" <> 'cancelled'
    ), 0), 0)), 0)
    FROM "order_lines" l ${lineStock.join}
    JOIN "orders" o ON o."id" = l."order_id"
    WHERE o."state" <> 'cancelled'
      AND o."stock_exception" = 0
      AND l."fulfillment_type" = 'physical'
      AND ${lineStock.locationId} = ${stockLevels.locationId}
      AND ${lineStock.variantId} = ${stockLevels.variantId}
  )`
}

/**
 * On-hand from the ledger. `reservation` and `release` only move the `reserved` counter
 * (`units` is the base-unit delta of that counter, not of `on_hand`), so they are excluded.
 */
function movementUnitsSql() {
  return sql<number>`(
    SELECT coalesce(sum(m."units"), 0)
    FROM "stock_movements" m
    WHERE m."variant_id" = ${stockLevels.variantId}
      AND m."location_id" = ${stockLevels.locationId}
      AND m."kind" NOT IN ('reservation', 'release')
  )`
}

/**
 * Read-only consistency report for stock counters (04-stok §4). Never corrects:
 * - `reserved` is recomputed from open reservations plus unshipped order lines;
 * - `on_hand` is compared with the on-hand-affecting `stock_movements`.
 *
 * Pages over the `(variant_id, location_id)` primary key so a job tick stays small; no `IN`
 * list is built, so D1's bound-parameter limit is not a concern.
 */
export async function auditReserved(
  p: Pick<Platform, "db">,
  input: AuditReservedInput = {},
): Promise<AuditReservedResult> {
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? DEFAULT_LIMIT)), MAX_LIMIT)
  const { cursor } = input
  const after = cursor
    ? sql`(${stockLevels.variantId} > ${cursor.variantId}
        OR (${stockLevels.variantId} = ${cursor.variantId}
          AND ${stockLevels.locationId} > ${cursor.locationId}))`
    : undefined

  const rows = await p.db
    .select({
      variantId: stockLevels.variantId,
      locationId: stockLevels.locationId,
      onHand: stockLevels.onHand,
      reserved: stockLevels.reserved,
      expectedReserved: sql<number>`${openReservedSql()} + ${unshippedSql()}`,
      // nested: in a one-table select drizzle drops the table name of a column used directly, and
      // `m."variant_id" = "variant_id"` would add up every variant
      movementUnits: sql<number>`${movementUnitsSql()}`,
    })
    .from(stockLevels)
    .where(after)
    .orderBy(stockLevels.variantId, stockLevels.locationId)
    .limit(limit + 1)

  const page = rows.slice(0, limit)
  const drifts: StockDrift[] = []
  for (const row of page) {
    const expectedReserved = Number(row.expectedReserved)
    const movementUnits = Number(row.movementUnits)
    if (row.reserved !== expectedReserved) {
      drifts.push({
        variantId: row.variantId,
        locationId: row.locationId,
        kind: "reserved",
        stored: row.reserved,
        expected: expectedReserved,
      })
    }
    if (row.onHand !== movementUnits) {
      drifts.push({
        variantId: row.variantId,
        locationId: row.locationId,
        kind: "on_hand",
        stored: row.onHand,
        expected: movementUnits,
      })
    }
  }

  const last = page.at(-1)
  return {
    checked: page.length,
    drifts,
    nextCursor:
      rows.length > limit && last
        ? { variantId: last.variantId, locationId: last.locationId }
        : null,
  }
}
