import {
  channelStockLocations,
  productVariants,
  stockLocations,
  variantChannels,
} from "@openmers/db"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { chunked } from "../../../platform"
import { setStock } from "../levels/setStock"
import { loadLowStockThreshold } from "../settings"
import { type StockCtx, StockError } from "../types"
import { echo, parseStockCsv, type StockCsvRowError } from "./parseStockCsv"

export type StockImportResult = {
  /** Non-blank data rows after the header. */
  total: number
  applied: number
  /** Every row that was not applied, sorted by line. */
  errors: StockCsvRowError[]
}

/** Per-row permission check (record access scope); `false` reports the row as not found. */
export type StockImportMayWrite = (
  variantPublicId: string,
  locationPublicId: string,
) => Promise<boolean>

async function variantsBySku(ctx: StockCtx, skus: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const part of chunked([...new Set(skus)])) {
    const rows = await ctx.platform.db
      .select({ sku: productVariants.sku, publicId: productVariants.publicId })
      .from(productVariants)
      .innerJoin(
        variantChannels,
        and(
          eq(variantChannels.variantId, productVariants.id),
          eq(variantChannels.channelId, ctx.channel.id),
        ),
      )
      .where(and(inArray(productVariants.sku, part), isNull(productVariants.deletedAt)))
    for (const row of rows) out.set(row.sku, row.publicId)
  }
  return out
}

/** `ctx.channel`'s location keys: the public id, or the name (case-insensitive) when it is unique. */
async function locationsByKey(ctx: StockCtx): Promise<Map<string, string | null>> {
  const rows = await ctx.platform.db
    .select({ publicId: stockLocations.publicId, name: stockLocations.name })
    .from(stockLocations)
    .innerJoin(
      channelStockLocations,
      and(
        eq(channelStockLocations.locationId, stockLocations.id),
        eq(channelStockLocations.channelId, ctx.channel.id),
      ),
    )
  const out = new Map<string, string | null>()
  for (const row of rows) {
    const name = row.name.trim().toLowerCase()
    out.set(name, out.has(name) ? null : row.publicId)
  }
  for (const row of rows) out.set(row.publicId, row.publicId)
  return out
}

/**
 * Stock CSV import (`sku,location,on_hand`): each valid row is an absolute `setStock` write (its own
 * `atomic()`), so one bad row never blocks the others. Errors keep the CSV line and a reason.
 */
export async function importStockCsv(
  ctx: StockCtx,
  csv: string,
  mayWrite: StockImportMayWrite = async () => true,
): Promise<StockImportResult> {
  const parsed = parseStockCsv(csv)
  const errors = [...parsed.errors]
  let applied = 0
  if (parsed.entries.length > 0) {
    const variants = await variantsBySku(
      ctx,
      parsed.entries.map((entry) => entry.sku),
    )
    const locations = await locationsByKey(ctx)
    const thresholds = { low: await loadLowStockThreshold(ctx.platform.db, ctx.channel.id) }
    for (const entry of parsed.entries) {
      const fail = (message: string) => errors.push({ line: entry.line, message })
      const variantPublicId = variants.get(entry.sku)
      const locationPublicId =
        locations.get(entry.location) ?? locations.get(entry.location.toLowerCase())
      if (locationPublicId === null) {
        fail(`location name ${echo(entry.location)} is not unique; use its id`)
        continue
      }
      if (
        !variantPublicId ||
        !locationPublicId ||
        !(await mayWrite(variantPublicId, locationPublicId))
      ) {
        // One message for unknown, other-channel and denied rows: no cross-channel existence oracle.
        fail(`sku ${echo(entry.sku)} or location ${echo(entry.location)} not found`)
        continue
      }
      try {
        await setStock(ctx, {
          variantPublicId,
          locationPublicId,
          onHand: entry.onHand,
          thresholds,
          refType: "import",
        })
        applied++
      } catch (error) {
        if (!(error instanceof StockError)) throw error
        fail(error.message)
      }
    }
  }
  errors.sort((a, b) => a.line - b.line)
  return { total: parsed.dataRows, applied, errors }
}
