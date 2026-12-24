import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { downloadCsv } from "../../lib/downloadCsv"
import { repeatable } from "../../lib/repeatable"
import { m } from "../../paraglide/messages.js"
import { splitProductCsv } from "../products/productImportChunks"
import { toMajorUnits } from "./money"
import type { PriceList } from "./priceForm"

export type PriceImportResult = Awaited<ReturnType<typeof rpc.admin.prices.importCsv>>

/** Matches PRICE_IMPORT_MAX_ROWS in @openmers/core and the text limit of the contract. */
const MAX_ROWS = 200
const MAX_CHARS = 200_000

/** Downloads the whole list with its final prices; `origin` tells a typed price from the rule's. */
export async function exportPrices(list: PriceList): Promise<void> {
  const rows = [["sku", "product", "variant", "price", "compare_at", "currency", "origin"]]
  let cursor: string | undefined
  do {
    const input = { priceListPublicId: list.publicId, limit: MAX_ROWS, cursor }
    const page = await rpc.admin.prices.list(input)
    for (const row of page.items) {
      const amount = (minor: number | null) =>
        minor === null ? "" : toMajorUnits(minor, list.currency)
      rows.push([
        row.sku,
        row.productName,
        row.variantName,
        amount(row.amount),
        amount(row.compareAtAmount),
        list.currency,
        row.origin,
      ])
    }
    cursor = page.nextCursor ?? undefined
  } while (cursor)
  downloadCsv(rows, `${list.name}-${list.currency}.csv`)
}

/** Price CSV of any length, sent in server-sized parts; error lines are those of the whole file. */
export async function importPrices(list: PriceList, csv: string): Promise<PriceImportResult> {
  const result: PriceImportResult = { total: 0, applied: 0, unchanged: 0, errors: [] }
  for (const part of splitProductCsv(csv, MAX_ROWS, MAX_CHARS)) {
    const input = { priceListPublicId: list.publicId, csv: part.text }
    const next = await repeatable(() => rpc.admin.prices.importCsv(input)).catch((failure) => {
      if (result.applied === 0) throw failure
      throw new Error(
        m.stopped_after_rows_importing_the_file_again_is({
          applied: result.applied,
          message: toApiError(failure).message,
        }),
      )
    })
    result.total += next.total
    result.applied += next.applied
    result.unchanged += next.unchanged
    for (const error of next.errors) {
      result.errors.push({ ...error, line: part.lines.get(error.line) ?? error.line })
    }
  }
  return result
}
