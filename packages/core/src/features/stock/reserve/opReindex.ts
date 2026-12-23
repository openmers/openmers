import { outbox } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { backorderRoomSql, soldFromSql } from "../../../lib/setParts"
import { type AtomicStatement, guardedInsertStatement } from "../../../platform"
import { reindexJob } from "../../catalog/products/statements"
import { rowEventId } from "../../ids/rowPublicId"
import { outboxValues } from "../../outbox/enqueueStatement"
import { channelAvailableSql, channelDeltaSql } from "../levels/channelAvailable"
import { bucketSql } from "../levels/statements"
import { lowStockThresholdSql } from "../notify/lowStock"
import { StockError, type StockLine } from "../types"

/** Validated ints go in as literals so the line count does not hit D1's bound parameter cap. */
function literal(value: number): SQL {
  if (!Number.isSafeInteger(value)) throw new StockError("INVALID_INPUT", "ids must be integers")
  return sql.raw(String(value))
}

/**
 * True if, for any active channel selling from one of the written warehouses, the bucket of
 * target variant `t` (sold from the stock variant, `units` of it per piece: itself, a pack on it or a set with it)
 * differs before and after the lines. Each channel uses its stored low-stock threshold.
 */
function bucketMoves(variantId: number, lines: readonly StockLine[], sign: 1 | -1): SQL {
  const channel = sql`w."channel_id"`
  const before = sql`(${channelAvailableSql(literal(variantId), channel)} + ${backorderRoomSql(literal(variantId))})`
  const delta = sql.join(
    lines.map((l) => channelDeltaSql(literal(sign * l.quantity), channel, literal(l.locationId))),
    sql` + `,
  )
  const after = sql`(${before} + ${delta})`
  const per = (n: SQL) => sql`CAST(${n} / t."units" AS INTEGER)`
  const low = lowStockThresholdSql(channel)
  const locations = sql.join(
    lines.map((l) => literal(l.locationId)),
    sql`, `,
  )
  return sql`EXISTS (SELECT 1 FROM "channel_stock_locations" w
    JOIN "stock_locations" wl ON wl."id" = w."location_id" AND wl."active" = 1
    WHERE w."location_id" IN (${locations})
      AND ${bucketSql(per(before), low)} <> ${bucketSql(per(after), low)})`
}

/**
 * `reindex` jobs for a reserve (`sign` −1) or release (+1) on these lines: per stock variant, its
 * own product and every live pack or set sold from it, each only when its bucket changes and `guard`
 * holds. They read the level rows **before** the write, so put them before the `stock_levels` update.
 */
export function opReindexStatements(
  lines: readonly StockLine[],
  sign: 1 | -1,
  guard: SQL,
  now: number,
): AtomicStatement[] {
  const byVariant = new Map<number, StockLine[]>()
  for (const line of lines) {
    byVariant.set(line.variantId, [...(byVariant.get(line.variantId) ?? []), line])
  }
  const product = sql`(SELECT p."public_id" FROM "products" p WHERE p."id" = t."product_id")`
  return [...byVariant].map(([variantId, own]) => {
    const v = literal(variantId)
    const stmt = guardedInsertStatement(
      outbox,
      {
        ...outboxValues(reindexJob(""), now),
        publicId: rowEventId(),
        payload: sql`json_object('product', ${product})`,
        dedupeKey: sql`'product:' || ${product}`,
      },
      sql`${guard} AND ${bucketMoves(variantId, own, sign)}`,
      sql`${soldFromSql((id) => sql`${id} = ${v}`)} t`,
    )
    // a pack on the same product dedupes onto the pending job
    return { ...stmt, sql: `${stmt.sql} on conflict do nothing` }
  })
}
