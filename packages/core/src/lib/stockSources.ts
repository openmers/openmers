import type { StockSource } from "@openmers/db"

export type { StockSource }

/** What is left at each warehouse, in the order it should be used; `takeUnits` lowers it in place. */
export type StockPool = StockSource[]

/** Takes up to `units` of a stock row from the pool, first entries first. */
export function takeUnits(pool: StockPool, variantId: number, units: number): StockSource[] {
  const out: StockSource[] = []
  let left = units
  for (const entry of pool) {
    if (left <= 0) break
    if (entry.variantId !== variantId || entry.units <= 0) continue
    const taken = Math.min(entry.units, left)
    entry.units -= taken
    left -= taken
    out.push({ variantId, locationId: entry.locationId, units: taken })
  }
  return out
}

/** Sums the entries of one stock row at one warehouse; the first entry keeps its place. */
export function mergeSources(sources: readonly StockSource[]): StockSource[] {
  const by = new Map<string, StockSource>()
  for (const s of sources) {
    const key = `${s.variantId}:${s.locationId}`
    const prev = by.get(key)
    if (prev) prev.units += s.units
    else by.set(key, { ...s })
  }
  return [...by.values()]
}

/** `null` when each stock row has one warehouse: the line's own location columns say it all. */
export function splitOrNull(sources: readonly StockSource[]): StockSource[] | null {
  const merged = mergeSources(sources)
  return new Set(merged.map((s) => s.variantId)).size < merged.length ? merged : null
}

/** What `sources` still holds after `used`, never below zero. */
export function remainingPool(
  sources: readonly StockSource[],
  used: readonly StockSource[],
): StockPool {
  const pool = mergeSources(sources)
  for (const u of used) {
    const entry = pool.find((s) => s.variantId === u.variantId && s.locationId === u.locationId)
    if (entry) entry.units = Math.max(0, entry.units - u.units)
  }
  return pool
}

export type StockAt = {
  variantId: number
  locationId: number
  sellable: number
  backorder?: number
}

/**
 * Units of one stock row from the warehouses in `levels` (priority order): the first one that covers
 * them alone, else the first ones that cover them together; `null` when all of them do not. What is really there goes first: units on `backorder`
 * (counted in `sellable`) are taken only when it does not suffice, all from one warehouse.
 */
export function chooseSources(
  levels: readonly StockAt[],
  variantId: number,
  units: number,
): StockSource[] | null {
  const own = levels.filter((level) => level.variantId === variantId)
  const there = (level: StockAt) => level.sellable - (level.backorder ?? 0)
  const alone = own.find((level) => there(level) >= units)
  if (alone) return [{ variantId, locationId: alone.locationId, units }]
  const taken = takeUnits(
    own.map((level) => ({ variantId, locationId: level.locationId, units: there(level) })),
    variantId,
    units,
  )
  if (taken.reduce((sum, s) => sum + s.units, 0) === units) return taken
  const later = own.find((level) => level.sellable >= units)
  return later ? [{ variantId, locationId: later.locationId, units }] : null
}
