import { describe, expect, it } from "vitest"
import {
  type ImportResult,
  MAX_ROWS_PER_CHUNK,
  mergeProductImportResults,
  ProductImportChunkError,
  splitProductCsv,
} from "./productImportChunks"

const header = "sku,name,taxCategoryCode"
const row = (n: number) => `A${n},Product ${n},standard`

describe("splitProductCsv", () => {
  it("splits 501 data rows into 500 + 1 chunks, each with the header", () => {
    const data = Array.from({ length: 501 }, (_, index) => row(index + 1))
    const chunks = splitProductCsv([header, ...data].join("\n"))

    expect(chunks).toHaveLength(2)
    expect(chunks[0]?.text.split("\n")).toHaveLength(1 + MAX_ROWS_PER_CHUNK)
    expect(chunks[1]?.text.split("\n")).toHaveLength(1 + 1)
    expect(chunks[0]?.text.startsWith(`${header}\n`)).toBe(true)
    expect(chunks[1]?.text.startsWith(`${header}\n`)).toBe(true)
    expect(chunks[0]?.lines.get(2)).toBe(2)
    expect(chunks[1]?.lines.get(2)).toBe(502)
  })

  it("keeps quoted multi-line fields intact and skips blank lines", () => {
    const text = `${header}\nA1,One,standard\n\nA2,"Two\nlines",standard\n`
    const [chunk] = splitProductCsv(text)

    expect(chunk?.text).toBe(`${header}\nA1,One,standard\nA2,"Two\nlines",standard`)
    expect(chunk?.lines.get(1)).toBe(1)
    expect(chunk?.lines.get(2)).toBe(2)
    expect(chunk?.lines.get(3)).toBe(4)
  })

  it("handles CRLF and a header below leading blank lines", () => {
    const text = `\r\n\r\n${header}\r\nA1,One,standard\r\nA2,Two,standard\r\n`
    const [chunk] = splitProductCsv(text)

    expect(chunk?.text).toBe(`${header}\nA1,One,standard\nA2,Two,standard`)
    expect(chunk?.lines.get(1)).toBe(3)
    expect(chunk?.lines.get(2)).toBe(4)
    expect(chunk?.lines.get(3)).toBe(5)
  })

  it("splits early to respect the character limit", () => {
    const rows = ["A1,One,tax", "A2,Two,tax"]
    const chunks = splitProductCsv([header, ...rows].join("\n"), 500, 40)

    expect(chunks).toHaveLength(2)
    expect(chunks[0]?.text).toBe(`${header}\n${rows[0]}`)
    expect(chunks[1]?.text).toBe(`${header}\n${rows[1]}`)
  })

  it("throws when a record cannot fit the character limit", () => {
    expect(() => splitProductCsv([header, row(1)].join("\n"), 500, 30)).toThrow(
      ProductImportChunkError,
    )
  })

  it("returns the original text when there is no header", () => {
    expect(splitProductCsv(" \n\n")[0]?.text).toBe(" \n\n")
  })
})

describe("mergeProductImportResults", () => {
  const first: ImportResult = {
    dryRun: true,
    total: 2,
    counts: { created: 1, updated: 1, unchanged: 0, failed: 0 },
    rows: [
      { line: 2, ok: true, status: "created", publicId: "p1", version: 1 },
      { line: 3, ok: true, status: "updated", publicId: "p2", version: 2 },
    ],
  }
  const next: ImportResult = {
    dryRun: true,
    total: 1,
    counts: { created: 0, updated: 0, unchanged: 0, failed: 1 },
    rows: [{ line: 2, ok: false, code: "INVALID_INPUT", message: "bad row" }],
  }

  it("sums counts and total, and maps lines back to the original file", () => {
    const merged = mergeProductImportResults(first, next, {
      text: "",
      lines: new Map([[2, 9]]),
    })

    expect(merged.total).toBe(3)
    expect(merged.counts).toEqual({ created: 1, updated: 1, unchanged: 0, failed: 1 })
    expect(merged.rows.map((entry) => entry.line)).toEqual([2, 3, 9])
    expect(merged.rows.at(-1)).toMatchObject({ ok: false, message: "bad row" })
  })

  it("maps the first chunk when there is nothing merged yet", () => {
    const merged = mergeProductImportResults(null, next, {
      text: "",
      lines: new Map([[2, 7]]),
    })

    expect(merged.rows[0]?.line).toBe(7)
    expect(merged.counts.failed).toBe(1)
  })
})
