import { describe, expect, it } from "vitest"
import { readCsvRecords } from "./readRecords"

describe("readCsvRecords", () => {
  it("keeps a newline inside quotes and numbers the next record by its real line", () => {
    expect(readCsvRecords('sku,note\nA,"two\nlines"\nB,x').records).toEqual([
      { line: 1, cells: ["sku", "note"] },
      { line: 2, cells: ["A", "two\nlines"] },
      { line: 4, cells: ["B", "x"] },
    ])
  })

  it("unescapes doubled quotes and keeps commas inside quotes", () => {
    expect(readCsvRecords('"say ""hi""","a,b"').records).toEqual([
      { line: 1, cells: ['say "hi"', "a,b"] },
    ])
  })

  it("treats a lone CR and a CRLF as record ends", () => {
    expect(readCsvRecords("a\rb\r\nc").records).toEqual([
      { line: 1, cells: ["a"] },
      { line: 2, cells: ["b"] },
      { line: 3, cells: ["c"] },
    ])
  })

  it("strips a leading BOM", () => {
    expect(readCsvRecords("\uFEFFsku,name\n1,x").records).toEqual([
      { line: 1, cells: ["sku", "name"] },
      { line: 2, cells: ["1", "x"] },
    ])
  })

  it("skips blank lines and a trailing newline", () => {
    expect(readCsvRecords("a\n\n , \nb\n")).toEqual({
      records: [
        { line: 1, cells: ["a"] },
        { line: 4, cells: ["b"] },
      ],
      errors: [],
    })
  })

  it("counts a lone CR inside quotes as a line break", () => {
    expect(readCsvRecords('a,"x\ry"\nb').records).toEqual([
      { line: 1, cells: ["a", "x\ry"] },
      { line: 3, cells: ["b"] },
    ])
  })

  it("counts a CRLF inside quotes as one line break", () => {
    expect(readCsvRecords('a,"x\r\ny"\nb').records).toEqual([
      { line: 1, cells: ["a", "x\r\ny"] },
      { line: 3, cells: ["b"] },
    ])
  })

  it("reports an unterminated quote at the record's line and returns no records", () => {
    expect(readCsvRecords('a\n"b,c\nd')).toEqual({
      records: [],
      errors: [{ line: 2, message: "unterminated quoted field" }],
    })
  })
})
