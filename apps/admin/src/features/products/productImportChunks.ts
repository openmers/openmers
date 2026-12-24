import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type ImportResult = Awaited<ReturnType<typeof rpc.admin.products.importCsv>>

/** A slice of the CSV that fits the server's per-request row and character limits. */
export type ProductImportChunk = {
  text: string
  /** Maps a line inside this chunk to the original file's physical line. */
  lines: ReadonlyMap<number, number>
}

/** Matches PRODUCT_IMPORT_MAX_ROWS in @openmers/core; the admin package cannot import core. */
export const MAX_ROWS_PER_CHUNK = 50

/** Matches PRODUCT_IMPORT_MAX_CSV_CHARS in @openmers/contract, which the package does not re-export. */
export const MAX_CHARS_PER_CHUNK = 1_000_000

/** The CSV cannot be split into a request the server would accept. */
export class ProductImportChunkError extends Error {}

type ScannedRecord = { line: number; text: string; blank: boolean }

function countNewlines(text: string): number {
  let total = 0
  for (let index = 0; index < text.length; index++) if (text[index] === "\n") total++
  return total
}

function recordCells(text: string): string[] {
  const cells: string[] = []
  let field = ""
  let inQuotes = false
  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index++
        } else {
          inQuotes = false
        }
      } else {
        field += character
      }
      continue
    }
    if (character === '"') {
      inQuotes = true
      continue
    }
    if (character === ",") {
      cells.push(field)
      field = ""
      continue
    }
    field += character
  }
  cells.push(field)
  return cells
}

function isBlank(text: string): boolean {
  return recordCells(text).every((cell) => cell.trim() === "")
}

/** Scans records without changing quoted fields, keeping their start line and raw text. */
function scanRecords(text: string): ScannedRecord[] {
  const records: ScannedRecord[] = []
  let index = text.charCodeAt(0) === 0xfeff ? 1 : 0
  let line = 1
  let recordLine = 1
  let recordStart = index
  let inQuotes = false

  const push = (end: number) => {
    const raw = text.slice(recordStart, end)
    records.push({ line: recordLine, text: raw, blank: isBlank(raw) })
  }

  for (; index < text.length; index++) {
    const character = text[index]
    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') index++
        else inQuotes = false
      } else if (character === "\n") {
        line++
      }
      continue
    }
    if (character === '"') {
      inQuotes = true
      continue
    }
    if (character === "\r" || character === "\n") {
      const end = index
      if (character === "\r" && text[index + 1] === "\n") index++
      push(end)
      line++
      recordLine = line
      recordStart = index + 1
    }
  }
  if (recordStart < text.length) push(text.length)
  return records
}

/** Splits into server-sized requests: header plus at most `maxRows` data records, blank lines skipped. */
export function splitProductCsv(
  text: string,
  maxRows = MAX_ROWS_PER_CHUNK,
  maxChars = MAX_CHARS_PER_CHUNK,
): ProductImportChunk[] {
  const records = scanRecords(text).filter((record) => !record.blank)
  const header = records[0]
  if (!header) return [{ text, lines: new Map() }]
  if (header.text.length > maxChars) {
    throw new ProductImportChunkError(
      m.csv_header_on_line_exceeds_the_character_import({ line: header.line, maxChars }),
    )
  }

  const chunks: ProductImportChunk[] = []
  let texts: string[] = []
  let lines = new Map<number, number>()
  let length = 0
  let rows = 0
  let nextLine = 1

  const start = () => {
    texts = [header.text]
    lines = new Map([[1, header.line]])
    length = header.text.length
    rows = 0
    nextLine = 1 + countNewlines(header.text) + 1
  }
  const flush = () => {
    chunks.push({ text: texts.join("\n"), lines })
  }

  start()
  for (const record of records.slice(1)) {
    const addition = 1 + record.text.length
    if (rows >= maxRows || (rows > 0 && length + addition > maxChars)) {
      flush()
      start()
    }
    if (length + addition > maxChars) {
      throw new ProductImportChunkError(
        m.csv_record_on_line_exceeds_the_character_import({ line: record.line, maxChars }),
      )
    }
    lines.set(nextLine, record.line)
    texts.push(record.text)
    length += addition
    rows++
    nextLine += countNewlines(record.text) + 1
  }
  flush()
  return chunks
}

/** Combines per-chunk results, summing counts and mapping each row line back to the file. */
export function mergeProductImportResults(
  previous: ImportResult | null,
  next: ImportResult,
  chunk: ProductImportChunk,
): ImportResult {
  const rows = next.rows.map((row) => ({ ...row, line: chunk.lines.get(row.line) ?? row.line }))
  const unknownTaxCategories = (next.unknownTaxCategories ?? []).map((item) => ({
    ...item,
    line: chunk.lines.get(item.line) ?? item.line,
  }))
  const mergedUnknown = [...(previous?.unknownTaxCategories ?? []), ...unknownTaxCategories]
  if (!previous) {
    return {
      ...next,
      rows,
      ...(mergedUnknown.length > 0 ? { unknownTaxCategories: mergedUnknown } : {}),
    }
  }
  // The server only sees one chunk, so repeats across chunks are flagged here.
  const firstLines = new Map<string, number>()
  for (const row of previous.rows) {
    if (row.ok && row.sku && !firstLines.has(row.sku)) firstLines.set(row.sku, row.line)
  }
  const flagged = rows.map((row) => {
    const first = row.ok && row.sku ? firstLines.get(row.sku) : undefined
    return first === undefined ? row : { ...row, warning: m.same_sku_as_line({ first }) }
  })
  return {
    dryRun: next.dryRun,
    total: previous.total + next.total,
    counts: {
      created: previous.counts.created + next.counts.created,
      updated: previous.counts.updated + next.counts.updated,
      unchanged: previous.counts.unchanged + next.counts.unchanged,
      failed: previous.counts.failed + next.counts.failed,
    },
    rows: [...previous.rows, ...flagged],
    ...(mergedUnknown.length > 0 ? { unknownTaxCategories: mergedUnknown } : {}),
  }
}
