import { describe, expect, it } from "vitest"
import { collectionCreateInputSchema, collectionUpdateInputSchema } from "./collections"
import { adminFulfillmentsCreate } from "./fulfillments"
import { adminRedirectsCreate } from "./redirects"
import { adminStockLevelsAdjust } from "./stock"

const line = { orderLineId: "ol_1", quantity: 1 }

describe("admin contract bounds", () => {
  it("fulfillment lines accept 100 entries and reject 101", () => {
    const schema = adminFulfillmentsCreate.inputSchema
    expect(schema.safeParse({ orderId: "ord_1", lines: Array(100).fill(line) }).success).toBe(true)
    expect(schema.safeParse({ orderId: "ord_1", lines: Array(101).fill(line) }).success).toBe(false)
  })

  it("collection filters accept only an empty array", () => {
    const en = [{ lang: "en", name: "x" }]
    expect(collectionCreateInputSchema.safeParse({ translations: en, filters: [] }).success).toBe(
      true,
    )
    expect(
      collectionCreateInputSchema.safeParse({ translations: en, filters: [{ code: "x" }] }).success,
    ).toBe(false)
    const update = { publicId: "col_1", version: 0, patch: {}, filters: [{ code: "x" }] }
    expect(collectionUpdateInputSchema.safeParse(update).success).toBe(false)
  })

  it("stock adjust delta stays within safe integers and non-zero", () => {
    const schema = adminStockLevelsAdjust.inputSchema
    const base = { variantPublicId: "var_1", locationPublicId: "loc_1" }
    expect(schema.safeParse({ ...base, delta: 1 }).success).toBe(true)
    expect(schema.safeParse({ ...base, delta: -1 }).success).toBe(true)
    expect(schema.safeParse({ ...base, delta: Number.MAX_SAFE_INTEGER }).success).toBe(true)
    expect(schema.safeParse({ ...base, delta: Number.MIN_SAFE_INTEGER }).success).toBe(true)
    expect(schema.safeParse({ ...base, delta: 0 }).success).toBe(false)
    expect(schema.safeParse({ ...base, delta: Number.MAX_SAFE_INTEGER + 1 }).success).toBe(false)
    expect(schema.safeParse({ ...base, delta: Number.MIN_SAFE_INTEGER - 1 }).success).toBe(false)
    expect(schema.safeParse({ ...base, delta: 1.5 }).success).toBe(false)
  })

  it("redirect create input has no client-controlled source", () => {
    const parsed = adminRedirectsCreate.inputSchema.parse({
      fromPath: "/a",
      toPath: "/b",
      source: "auto",
    }) as Record<string, unknown>
    expect(parsed).not.toHaveProperty("source")
  })
})
