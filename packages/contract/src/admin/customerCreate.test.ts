import { describe, expect, it } from "vitest"
import { adminCustomersCreate } from "./customerCreate"

const schema = adminCustomersCreate.inputSchema
const base = { email: "ada@example.com" }

describe("admin customers create phone schema", () => {
  it("accepts common phone formats", () => {
    expect(schema.parse({ ...base, phone: "+90 532 123 45 67" }).phone).toBe("+90 532 123 45 67")
    expect(schema.parse({ ...base, phone: "(212) 555-0100" }).phone).toBe("(212) 555-0100")
  })

  it("rejects invalid phones", () => {
    expect(() => schema.parse({ ...base, phone: "abc" })).toThrow()
    expect(() => schema.parse({ ...base, phone: "12" })).toThrow()
  })

  it("treats an empty phone as absent", () => {
    expect(schema.parse({ ...base, phone: "   " }).phone).toBeUndefined()
    expect(schema.parse(base).phone).toBeUndefined()
  })
})
