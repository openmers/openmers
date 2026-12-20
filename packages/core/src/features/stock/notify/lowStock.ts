// Low-stock crossing producer (SIRA 238): a variant is low when its sellable quantity
// (`on_hand − reserved − safety` across the channel's active linked warehouses) is at or below the channel threshold. A write
// that moves it from above to at-or-below enqueues one `stock.low` event in the same `atomic()`;
// later writes below the threshold do not enqueue anything.

import { channelStockLocations, settings, stockLocations } from "@openmers/db"
import { and, eq, inArray, type SQL, sql } from "drizzle-orm"
import type { AtomicStatement, Db, Platform } from "../../../platform"
import { enqueueStatement } from "../../outbox"
import { channelAvailableSql, channelDeltaSql } from "../levels/channelAvailable"
import { DEFAULT_LOW_STOCK_THRESHOLD, STOCK_LOW_STOCK_THRESHOLD_KEY } from "../settings"

/** Outbox event the notify handler consumes; see `handlers/lowStockAdmin.ts`. */
export const STOCK_LOW_EVENT = "stock.low"

export type LowStockConfig = {
  channelId: number
  /** 0 disables the low bucket (04-stok §5), so no crossing is reported. */
  threshold: number | SQL
  now: number
}

/**
 * One variant and how this write changes its sellable quantity (negative reduces it). `locationId`
 * is the written warehouse; without it the delta is taken as already within the channel.
 */
export type LowStockTarget = { variantId: number; delta: number | SQL; locationId?: number | SQL }

/** True only when the write crosses the channel's sellable from above the threshold to at-or-below it. */
export function lowStockCrossingGuard(
  target: LowStockTarget,
  channelId: number,
  threshold: number | SQL,
): SQL {
  const before = channelAvailableSql(target.variantId, channelId)
  const delta = channelDeltaSql(target.delta, channelId, target.locationId)
  return sql`${threshold} > 0 AND ${before} > ${threshold}
    AND (${before} + ${delta}) <= ${threshold}`
}

/**
 * Conditional `INSERT outbox` rows, one `stock.low` event per crossing variant. `when` is the
 * caller's write guard, so nothing is queued when the stock write itself does not happen.
 */
export function lowStockStatements(
  p: Pick<Platform, "db">,
  config: LowStockConfig,
  targets: readonly LowStockTarget[],
  when?: SQL,
): AtomicStatement[] {
  if (typeof config.threshold === "number" && config.threshold <= 0) return []
  const statements: AtomicStatement[] = []
  for (const target of targets) {
    // A no-op delta (a shipment lowers on_hand and reserved together) cannot cross.
    if (typeof target.delta === "number" && target.delta === 0) continue
    const crossing = lowStockCrossingGuard(target, config.channelId, config.threshold)
    statements.push(
      enqueueStatement(
        p.db,
        {
          kind: "event",
          event: STOCK_LOW_EVENT,
          payload: { variant: target.variantId, channel: config.channelId },
        },
        config.now,
        when ? sql`(${when}) AND ${crossing}` : crossing,
      ),
    )
  }
  return statements
}

/**
 * Low-stock rows for a write to one warehouse: every channel selling from it (linked, active) can
 * cross, each with its own threshold (`config.threshold` for the writing channel).
 */
export async function locationLowStockStatements(
  p: Pick<Platform, "db">,
  config: LowStockConfig,
  locationPublicId: string,
  target: LowStockTarget,
  when?: SQL,
): Promise<AtomicStatement[]> {
  const channels = await p.db
    .select({ id: channelStockLocations.channelId })
    .from(channelStockLocations)
    .innerJoin(
      stockLocations,
      and(eq(stockLocations.id, channelStockLocations.locationId), eq(stockLocations.active, true)),
    )
    .where(eq(stockLocations.publicId, locationPublicId))
  return channels.flatMap(({ id }) =>
    lowStockStatements(
      p,
      {
        channelId: id,
        now: config.now,
        threshold: id === config.channelId ? config.threshold : lowStockThresholdSql(id),
      },
      [target],
      when,
    ),
  )
}

/** Sum the write quantities per variant so a multi-warehouse line can cross its variant threshold. */
export function variantDeltas(
  lines: readonly { variantId: number; quantity: number }[],
  sign: 1 | -1,
): LowStockTarget[] {
  const totals = new Map<number, number>()
  for (const line of lines) {
    totals.set(line.variantId, (totals.get(line.variantId) ?? 0) + line.quantity)
  }
  return [...totals].map(([variantId, quantity]) => ({ variantId, delta: sign * quantity }))
}

/**
 * Caller helper: the event config with the platform database attached. `channels` lists every
 * channel selling from the written warehouses; without it only `channelId` is checked.
 */
export type StockLowStock = LowStockConfig & { db: Db; channels?: readonly number[] }

/** Config for a write spanning these warehouses: every active-linked channel can cross. */
export async function linkedLowStockConfig(
  db: Db,
  channelId: number,
  now: number,
  locationIds: readonly number[],
): Promise<StockLowStock> {
  const rows =
    locationIds.length === 0
      ? []
      : await db
          .selectDistinct({ id: channelStockLocations.channelId })
          .from(channelStockLocations)
          .innerJoin(
            stockLocations,
            and(
              eq(stockLocations.id, channelStockLocations.locationId),
              eq(stockLocations.active, true),
            ),
          )
          .where(inArray(channelStockLocations.locationId, [...locationIds]))
  const channels = [...new Set([channelId, ...rows.map((row) => row.id)])]
  return { ...lowStockConfig(db, channelId, now), channels }
}

/**
 * Low-stock rows for a reserve over several warehouses. Each linked channel gets one target per
 * variant whose delta counts only the lines in warehouses that channel sells from.
 */
export function reserveLowStockStatements(
  config: StockLowStock,
  lines: readonly { variantId: number; locationId: number; quantity: number }[],
  when: SQL,
): AtomicStatement[] {
  const p = { db: config.db }
  if (!config.channels) return lowStockStatements(p, config, variantDeltas(lines, -1), when)
  return config.channels.flatMap((channelId) => {
    const byVariant = new Map<number, SQL[]>()
    for (const line of lines) {
      const parts = byVariant.get(line.variantId) ?? []
      parts.push(channelDeltaSql(-line.quantity, channelId, line.locationId))
      byVariant.set(line.variantId, parts)
    }
    const targets = [...byVariant].map(([variantId, parts]) => ({
      variantId,
      delta: sql`(${sql.join(parts, sql` + `)})`,
    }))
    const threshold =
      channelId === config.channelId ? config.threshold : lowStockThresholdSql(channelId)
    return lowStockStatements(p, { channelId, now: config.now, threshold }, targets, when)
  })
}

/** Channel → global → code default, resolved inside the write's own SQL (no extra round trip). */
export function lowStockThresholdSql(channelId: number | SQL): SQL {
  const key = STOCK_LOW_STOCK_THRESHOLD_KEY
  return sql`coalesce(
    (SELECT json_extract("value", '$') FROM ${settings}
      WHERE "scope" = 'channel' AND "scope_id" = ${channelId} AND "key" = ${key}),
    (SELECT json_extract("value", '$') FROM ${settings}
      WHERE "scope" = 'global' AND "scope_id" = 0 AND "key" = ${key}),
    ${DEFAULT_LOW_STOCK_THRESHOLD}
  )`
}

/** Producer config for one write; the threshold is resolved in SQL with the write. */
export function lowStockConfig(db: Db, channelId: number, now: number): StockLowStock {
  return { db, channelId, now, threshold: lowStockThresholdSql(channelId) }
}
