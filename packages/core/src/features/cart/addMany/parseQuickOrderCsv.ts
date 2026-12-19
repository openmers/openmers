import { MAX_LINE_QUANTITY } from "../lines/shared"

export type QuickOrderRow = { sku: string; quantity: number }
export type QuickOrderParse = { rows: QuickOrderRow[]; errors: { line: number; message: string }[] }

export const QUICK_ORDER_MAX_ROWS = 500
/** Errors past this count are dropped so a garbage paste cannot build a huge response. */
export const QUICK_ORDER_MAX_ERRORS = 50
export const QUICK_ORDER_MAX_CHARS = 200_000

/** Parses `sku,quantity` lines; a header line, blanks and `#` comments are skipped. */
export function parseQuickOrderCsv(text: string): QuickOrderParse {
  if (text.length > QUICK_ORDER_MAX_CHARS) {
    return {
      rows: [],
      errors: [{ line: 0, message: `Input is longer than ${QUICK_ORDER_MAX_CHARS} characters.` }],
    }
  }
  const rows: QuickOrderRow[] = []
  const errors: QuickOrderParse["errors"] = []
  const fail = (line: number, message: string) => {
    if (errors.length < QUICK_ORDER_MAX_ERRORS) errors.push({ line, message })
  }
  let first = true
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim()
    if (line === "" || line.startsWith("#")) return
    const [sku = "", qty = ""] = line.split(/[,;\t]/).map((part) => part.trim())
    const isHeader = first && sku.toLowerCase() === "sku"
    first = false
    if (isHeader) return
    // digits only: Number() would also take "1e3", "0x10" and " "
    const quantity = /^\d+$/.test(qty) ? Number(qty) : Number.NaN
    if (sku === "" || !Number.isSafeInteger(quantity) || quantity < 1) {
      fail(index + 1, "Expected `sku,quantity` with a positive whole quantity.")
    } else if (quantity > MAX_LINE_QUANTITY) {
      fail(index + 1, `Quantity is at most ${MAX_LINE_QUANTITY}.`)
    } else if (rows.length >= QUICK_ORDER_MAX_ROWS) {
      fail(index + 1, `At most ${QUICK_ORDER_MAX_ROWS} rows.`)
    } else rows.push({ sku, quantity })
  })
  return { rows, errors }
}
