import { describe, expect, it } from "vitest"
import { adminBackInStockDemand } from "./backInStock"
import { collectionCreateInputSchema, collectionUpdateInputSchema } from "./collections"
import { adminCampaigns } from "./emailCampaigns"
import { adminFulfillmentsCreate, adminFulfillmentsMarkShipped } from "./fulfillments"
import { adminRedirectsCreate } from "./redirects"
import { adminReturnsReceive } from "./returns"
import { adminStockLevelsAdjust } from "./stockLevels"

const line = { orderLineId: "ol_1", quantity: 1 }

describe("admin contract bounds", () => {
  it("fulfillment lines accept 100 entries and reject 101", () => {
    const schema = adminFulfillmentsCreate.inputSchema
    expect(schema.safeParse({ orderId: "ord_1", lines: Array(100).fill(line) }).success).toBe(true)
    expect(schema.safeParse({ orderId: "ord_1", lines: Array(101).fill(line) }).success).toBe(false)
  })

  it("blank carrier and tracking number mean not given", () => {
    const parsed = adminFulfillmentsMarkShipped.inputSchema.parse({
      id: "ful_1",
      carrier: "  ",
      trackingNumber: " TR1 ",
    })
    expect(parsed.carrier).toBeUndefined()
    expect(parsed.trackingNumber).toBe("TR1")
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

  it("returns receive restock accepts 1 to 100 entries", () => {
    const schema = adminReturnsReceive.inputSchema
    const line = { orderLineId: "ol_1", restockable: true }
    expect(schema.safeParse({ id: "ret_1" }).success).toBe(true)
    expect(schema.safeParse({ id: "ret_1", restock: [] }).success).toBe(false)
    expect(schema.safeParse({ id: "ret_1", restock: [line] }).success).toBe(true)
    expect(schema.safeParse({ id: "ret_1", restock: Array(100).fill(line) }).success).toBe(true)
    expect(schema.safeParse({ id: "ret_1", restock: Array(101).fill(line) }).success).toBe(false)
  })

  it("email campaign public ids stay within 1 to 64 characters", () => {
    const schemas = [
      adminCampaigns.get,
      adminCampaigns.update,
      adminCampaigns.delete,
      adminCampaigns.queue,
      adminCampaigns.stop,
      adminCampaigns.duplicate,
      adminCampaigns.preview,
    ]
    for (const procedure of schemas) {
      const input = procedure.inputSchema
      expect(input.safeParse({ publicId: "cmp_1" }).success).toBe(true)
      expect(input.safeParse({ publicId: "x".repeat(64) }).success).toBe(true)
      expect(input.safeParse({ publicId: "" }).success).toBe(false)
      expect(input.safeParse({ publicId: "x".repeat(65) }).success).toBe(false)
    }
  })

  it("back-in-stock demand cursor stays within 1 to 512 characters", () => {
    const schema = adminBackInStockDemand.inputSchema
    expect(schema.safeParse({}).success).toBe(true)
    expect(schema.safeParse({ cursor: "c1" }).success).toBe(true)
    expect(schema.safeParse({ cursor: "x".repeat(512) }).success).toBe(true)
    expect(schema.safeParse({ cursor: "" }).success).toBe(false)
    expect(schema.safeParse({ cursor: "x".repeat(513) }).success).toBe(false)
  })
})
