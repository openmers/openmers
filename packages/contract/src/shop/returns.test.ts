import { describe, expect, it } from "vitest"
import { adminReturnsCreate } from "../admin/returns"
import { shopReturns } from "./returns"

const line = (i: number) => ({ orderLineId: `ol_${i}`, quantity: 1 })
const lines = (n: number) => Array.from({ length: n }, (_, i) => line(i))

describe("return lines cap", () => {
  it("shop request accepts 1..100 lines and rejects 101", () => {
    const schema = shopReturns.request.inputSchema
    const base = { orderId: "ord_1", kind: "withdrawal" as const }
    expect(() => schema.parse({ ...base, lines: lines(1) })).not.toThrow()
    expect(() => schema.parse({ ...base, lines: lines(100) })).not.toThrow()
    expect(() => schema.parse({ ...base, lines: lines(101) })).toThrow()
    expect(() => schema.parse({ ...base, lines: [] })).toThrow()
  })

  it("admin create accepts 1..100 lines and rejects 101", () => {
    const schema = adminReturnsCreate.inputSchema
    const base = { orderId: "ord_1", kind: "withdrawal" as const }
    expect(() => schema.parse({ ...base, lines: lines(1) })).not.toThrow()
    expect(() => schema.parse({ ...base, lines: lines(100) })).not.toThrow()
    expect(() => schema.parse({ ...base, lines: lines(101) })).toThrow()
    expect(() => schema.parse({ ...base, lines: [] })).toThrow()
  })
})
