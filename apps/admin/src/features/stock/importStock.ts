import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { repeatable } from "../../lib/repeatable"
import { m } from "../../paraglide/messages.js"
import { splitProductCsv } from "../products/productImportChunks"

export type StockImportResult = Awaited<ReturnType<typeof rpc.admin.stock.levels.importCsv>>

/** Matches STOCK_IMPORT_MAX_ROWS in @openmers/core, which the admin cannot import. */
const MAX_ROWS = 100

/** Stock CSV of any length, sent in server-sized parts; error lines are those of the whole file. */
export async function importStock(csv: string): Promise<StockImportResult> {
  const result: StockImportResult = { total: 0, applied: 0, errors: [] }
  for (const part of splitProductCsv(csv, MAX_ROWS)) {
    const send = () => rpc.admin.stock.levels.importCsv({ csv: part.text })
    const next = await repeatable(send).catch((failure) => {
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
    for (const error of next.errors) {
      result.errors.push({ ...error, line: part.lines.get(error.line) ?? error.line })
    }
  }
  return result
}
