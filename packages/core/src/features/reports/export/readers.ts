import { csvLine } from "./csv"
import { type CsvResult, EXPORT_PAGE, HEADERS, type RowLoader } from "./rows"
import type { ExportKind } from "./types"

/** The file is built in memory, twice while it is joined; a Worker has 128 MB in all. */
const MAX_CHARS = 15_000_000

/**
 * Reads pages until exhausted or `maxRows` or `maxChars` is reached. It fetches one extra row past the limit to
 * report truncation instead of silently cutting the file.
 */
export async function collectCsv(
  loader: RowLoader,
  kind: ExportKind,
  maxRows: number,
  maxChars = MAX_CHARS,
): Promise<CsvResult> {
  const lines = [csvLine(HEADERS[kind])]
  let rows = 0
  let after = 0
  let truncated = false
  let chars = 0
  for (;;) {
    const remaining = maxRows - rows
    const want = Math.min(EXPORT_PAGE, remaining + 1)
    const page = await loader(after, want)
    if (page.length === 0) break
    const take = Math.min(page.length, remaining)
    if (take === 0) {
      truncated = true
      break
    }
    for (let i = 0; i < take; i++) {
      const line = csvLine(page[i]?.cells ?? [])
      chars += line.length + 1
      if (chars > maxChars) return { lines, rows, truncated: true }
      lines.push(line)
      rows += 1
    }
    const last = page[take - 1]
    if (last) after = last.id
    if (take < page.length) {
      truncated = true
      break
    }
    if (page.length < want) break
  }
  return { lines, rows, truncated }
}
