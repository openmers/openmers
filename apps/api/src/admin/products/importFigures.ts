import { contract, RpcError } from "@openmers/contract"
import { importStockCsv, type ProductCsvEntry, parseAmount, setPrices } from "@openmers/core"
import { channelStockLocations, priceLists, productVariants, stockLocations } from "@openmers/db"
import { and, asc, eq, inArray, isNull } from "drizzle-orm"
import type { RpcEnv } from "../../rpc/context"
import { channelPermission, recordDenial } from "../accessScope"
import { productVariantGate } from "./access"

type Context = RpcEnv["Variables"]["rpc"]

/** Price and stock of one CSV row; `undefined` leaves the stored value alone. */
export type RowFigures = { line: number; sku: string; price?: number; stock?: number }

export const hasFigures = (row: RowFigures | undefined) =>
  row?.price !== undefined || row?.stock !== undefined

/** Reads the price and stock cells of a row, or says what is wrong with them. */
export function rowFigures(entry: ProductCsvEntry, currency: string): RowFigures | string {
  const figures: RowFigures = {
    line: entry.line,
    sku: entry.input.variants[0]?.sku?.trim() ?? "",
  }
  if (entry.price !== undefined) {
    const price = parseAmount(entry.price, currency)
    if (price === null) {
      return `price must be an amount in ${currency} such as 1234.50, got "${entry.price}"`
    }
    figures.price = price
  }
  if (entry.stock !== undefined) {
    if (!/^\d{1,9}$/.test(entry.stock)) {
      return `stock must be a whole number, got "${entry.stock}"`
    }
    figures.stock = Number(entry.stock)
  }
  return figures
}

/** Where the figures go; an empty id means that no row carries that column. */
export type FigureTargets = { priceList: string; location: string }

/**
 * Checked before any row is written: the columns need the same permissions as their own endpoints,
 * and the shop a price list and a warehouse to put them in.
 */
export async function figureTargets(
  context: Context,
  rows: readonly RowFigures[],
): Promise<FigureTargets> {
  const may = (permission: string) => {
    if (context.ctx.actor.permissions.has(permission)) return
    throw new RpcError("FORBIDDEN", { message: `the file needs the ${permission} permission` })
  }
  const targets: FigureTargets = { priceList: "", location: "" }
  if (rows.some((row) => row.price !== undefined)) {
    may("prices:write")
    targets.priceList = await defaultList(context)
  }
  if (rows.some((row) => row.stock !== undefined)) {
    may("stock:write")
    targets.location = await firstLocation(context)
  }
  return targets
}

async function variantIds(context: Context, skus: string[]): Promise<Map<string, string>> {
  const rows = await context.platform.db
    .select({ sku: productVariants.sku, id: productVariants.publicId })
    .from(productVariants)
    .where(and(inArray(productVariants.sku, skus), isNull(productVariants.deletedAt)))
  return new Map(rows.map((row) => [row.sku, row.id]))
}

async function defaultList(context: Context): Promise<string> {
  const id = context.ctx.channel.defaultPriceListId
  const [list] = id
    ? await context.platform.db
        .select({ id: priceLists.publicId })
        .from(priceLists)
        .where(eq(priceLists.id, id))
    : []
  if (!list) throw new RpcError("BAD_REQUEST", { message: "the shop has no default price list" })
  return list.id
}

/** The warehouse orders are taken from first, if this admin may write to it. */
async function firstLocation(context: Context): Promise<string> {
  const [location] = await context.platform.db
    .select({ id: stockLocations.publicId })
    .from(channelStockLocations)
    .innerJoin(stockLocations, eq(stockLocations.id, channelStockLocations.locationId))
    .where(eq(channelStockLocations.channelId, context.ctx.channel.id))
    .orderBy(asc(channelStockLocations.priority), asc(stockLocations.id))
    .limit(1)
  if (!location) throw new RpcError("BAD_REQUEST", { message: "the shop has no stock location" })
  const procedure = contract.admin.stock.levels.importCsv
  const denial = await recordDenial(context, procedure, "locations", location.id)
  if (denial) throw new RpcError(denial)
  return location.id
}

/**
 * Writes the figures through the price and stock endpoints' own functions: the price into the
 * channel's default list, the stock as a count at its first location. Returns the rows that failed.
 */
export async function importFigures(
  context: Context,
  rows: readonly RowFigures[],
  targets: FigureTargets,
): Promise<Map<number, string>> {
  const failed = new Map<number, string>()
  const { ctx } = context
  // A SKU repeated in the file: the later row wins, as it does for the other columns.
  const bySku = [...new Map(rows.map((row) => [row.sku, row])).values()]

  const priced = bySku.filter((row) => row.price !== undefined)
  if (priced.length > 0) {
    const procedure = contract.admin.prices.set
    const ids = await variantIds(
      context,
      priced.map((row) => row.sku),
    )
    const results = await setPrices(ctx, {
      priceListPublicId: targets.priceList,
      items: priced.map((row) => ({
        variantPublicId: ids.get(row.sku) ?? "",
        amount: row.price as number,
      })),
      canSyncTo: channelPermission(context, procedure)?.holds ?? (() => false),
      mayWrite: await productVariantGate(context, procedure),
    })
    for (const result of results) {
      const row = priced[result.index]
      if (row && !result.ok) failed.set(row.line, `price: ${result.message}`)
    }
  }

  const stocked = bySku.filter((row) => row.stock !== undefined)
  if (stocked.length > 0) {
    const cell = (value: string) => `"${value.replaceAll('"', '""')}"`
    const lines = stocked.map((row) => `${cell(row.sku)},${targets.location},${row.stock}`)
    const mayWrite = await productVariantGate(context, contract.admin.stock.levels.importCsv)
    const csv = ["sku,location,on_hand", ...lines].join("\n")
    const { errors } = await importStockCsv(ctx, csv, mayWrite)
    for (const error of errors) {
      const row = stocked[error.line - 2]
      if (row) failed.set(row.line, `stock: ${error.message}`)
    }
  }
  return failed
}
