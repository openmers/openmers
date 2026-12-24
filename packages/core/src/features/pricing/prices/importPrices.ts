import { prices, productChannels, productVariants } from "@openmers/db"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { unguardCsvCell } from "../../../lib/csvGuard"
import { readCsvRecords } from "../../../lib/csvRecords"
import { parseAmount } from "../../../lib/money/parseAmount"
import { inChunks } from "../../../platform"
import { findPriceList } from "../priceLists/statements"
import { type PricingCtx, PricingError } from "../types"
import { type SetPriceItem, setPrices } from "./setPrices"

/** Rows of one request; the admin splits a longer file. */
export const PRICE_IMPORT_MAX_ROWS = 200

export type PriceImportResult = {
  total: number
  applied: number
  /** Rows whose price is already the one in the list; a price from the rule stays one. */
  unchanged: number
  errors: { line: number; message: string }[]
}

type Row = { line: number; sku: string; amount: number; compareAt?: number | null }

function parse(csv: string, currency: string) {
  const { records, errors } = readCsvRecords(csv)
  const [header, ...data] = records
  const names = header?.cells.map((cell) => cell.trim().toLowerCase()) ?? []
  const [sku, price, compareAt] = ["sku", "price", "compare_at"].map((name) => names.indexOf(name))
  if (sku === undefined || price === undefined || compareAt === undefined || sku < 0 || price < 0) {
    throw new PricingError("INVALID_INPUT", "the file needs the columns sku and price")
  }
  if (data.length > PRICE_IMPORT_MAX_ROWS) {
    throw new PricingError("INVALID_INPUT", `at most ${PRICE_IMPORT_MAX_ROWS} rows at a time`)
  }
  const rows: Row[] = []
  for (const { line, cells } of data) {
    const cell = (at: number) => unguardCsvCell((cells[at] ?? "").trim())
    // An exported list has empty cells for variants without a price.
    if (cell(price) === "") continue
    const amount = parseAmount(cell(price), currency)
    const before = compareAt < 0 || cell(compareAt) === "" ? null : cell(compareAt)
    const compareAtAmount = before === null ? null : parseAmount(before, currency)
    if (amount === null || (before !== null && compareAtAmount === null)) {
      errors.push({ line, message: `prices must be amounts in ${currency} such as 1234.50` })
      continue
    }
    rows.push({
      line,
      sku: cell(sku),
      amount,
      // Without the column the price before the discount stays as it is.
      ...(compareAt < 0 ? {} : { compareAt: compareAtAmount }),
    })
  }
  return { rows, errors, total: data.length }
}

/** Price CSV (`sku,price,compare_at`): writes the rows that differ from the list, by `setPrices`. */
export async function importPrices(
  ctx: PricingCtx,
  input: { priceListPublicId: string; csv: string } & Omit<
    Parameters<typeof setPrices>[1],
    "priceListPublicId" | "items"
  >,
): Promise<PriceImportResult> {
  const { csv, ...target } = input
  const { db } = ctx.platform
  const list = await findPriceList(db, input.priceListPublicId, ctx.channel.id)
  const { rows, errors, total } = parse(csv, list.currency)
  const known = await inChunks([...new Set(rows.map((row) => row.sku))], (skus) =>
    db
      .select({
        sku: productVariants.sku,
        publicId: productVariants.publicId,
        amount: prices.amount,
        compareAt: prices.compareAtAmount,
      })
      .from(productVariants)
      .innerJoin(
        productChannels,
        and(
          eq(productChannels.productId, productVariants.productId),
          eq(productChannels.channelId, ctx.channel.id),
        ),
      )
      .leftJoin(
        prices,
        and(
          eq(prices.priceListId, list.id),
          eq(prices.variantId, productVariants.id),
          eq(prices.minQty, 1),
        ),
      )
      .where(and(inArray(productVariants.sku, skus), isNull(productVariants.deletedAt))),
  )
  const bySku = new Map(known.map((variant) => [variant.sku, variant]))
  const changes: (SetPriceItem & { line: number })[] = []
  let unchanged = 0
  for (const { line, sku, amount, compareAt } of rows) {
    const variant = bySku.get(sku)
    if (!variant) {
      errors.push({ line, message: `sku "${sku.slice(0, 100)}" not found` })
      continue
    }
    const compareAtAmount = compareAt === undefined ? variant.compareAt : compareAt
    if (variant.amount === amount && variant.compareAt === compareAtAmount) unchanged++
    else changes.push({ line, variantPublicId: variant.publicId, amount, compareAtAmount })
  }
  let applied = 0
  if (changes.length > 0) {
    const items = changes.map(({ line: _, ...item }) => item)
    for (const result of await setPrices(ctx, { ...target, items })) {
      if (result.ok) applied++
      else errors.push({ line: changes[result.index]?.line ?? 0, message: result.message })
    }
  }
  return { total, applied, unchanged, errors: errors.sort((a, b) => a.line - b.line) }
}
