import { describe, expect, it } from "vitest"
import { storedLines } from "./returnRefund"

describe("storedLines", () => {
  it("parses stored JSON and an already parsed array", () => {
    const lines = [{ order_line_id: 3, quantity: 2 }]
    expect(storedLines(JSON.stringify(lines))).toEqual([{ orderLineId: 3, quantity: 2 }])
    expect(storedLines(lines)).toEqual([{ orderLineId: 3, quantity: 2 }])
  })

  it("returns no lines for corrupt JSON", () => {
    expect(storedLines("[{oops")).toEqual([])
  })
})
