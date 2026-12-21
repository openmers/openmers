import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** Copies a row with overrides; the column list comes from the schema so the test follows migrations. */
function clone(h: Harness, table: string, id: number, over: Record<string, unknown>): number {
  const cols = (h.sqlite.write.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[])
    .map((c) => c.name)
    .filter((c) => c !== "id")
  const select = cols.map((c) => (c in over ? "?" : `"${c}"`)).join(", ")
  const args = cols.filter((c) => c in over).map((c) => over[c])
  return h.run(
    `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(", ")})
     SELECT ${select} FROM "${table}" WHERE id = ?`,
    ...args,
    id,
  )
}

/** Second product carrying `sku`, linked to the channel like the seeded one unless told otherwise. */
function extraProduct(h: Harness, sku: string, status: string, linked: boolean): number {
  const productId = h.one<number>("SELECT id FROM products LIMIT 1")
  const variantId = h.one<number>("SELECT id FROM product_variants LIMIT 1")
  const product = clone(h, "products", productId, { public_id: `prd_${sku}`, status })
  const variant = clone(h, "product_variants", variantId, {
    public_id: `var_${sku}`,
    product_id: product,
    sku,
  })
  if (linked) {
    h.run(
      "INSERT INTO product_channels SELECT ?, channel_id, created_at FROM product_channels WHERE product_id = ?",
      product,
      productId,
    )
    h.run(
      "INSERT INTO variant_channels SELECT ?, channel_id, created_at FROM variant_channels WHERE variant_id = ?",
      variant,
      variantId,
    )
  }
  return variant
}

describe("shop cart addMany", () => {
  it("adds visible skus and reports hidden, draft, deleted and unknown ones as not found", async () => {
    const h = await commerceHarness(closers)
    extraProduct(h, "DRAFT-1", "draft", true)
    extraProduct(h, "OTHER-1", "active", false)
    const gone = extraProduct(h, "GONE-1", "active", true)
    h.run("UPDATE product_variants SET deleted_at = 1 WHERE id = ?", gone)

    const c = h.client()
    const csv =
      "sku,qty\nPEN-1,2\nDRAFT-1,1\nOTHER-1,1\nGONE-1,1\nNOPE,1\nPEN-1,1\nPEN-1,10000\nbad"
    const res = await c.call("shop/cart/addMany", { csv })
    expect(res.status).toBe(200)
    expect(res.json.results).toEqual([
      { sku: "PEN-1", quantity: 2, status: "added" },
      { sku: "DRAFT-1", quantity: 1, status: "not_found" },
      { sku: "OTHER-1", quantity: 1, status: "not_found" },
      { sku: "GONE-1", quantity: 1, status: "not_found" },
      { sku: "NOPE", quantity: 1, status: "not_found" },
      { sku: "PEN-1", quantity: 1, status: "added" },
    ])
    // over the per-line maximum is a parse error now, not a rejected row
    expect(res.json.errors).toEqual([
      { line: 8, message: expect.stringMatching(/at most 9999/) },
      { line: 9, message: expect.any(String) },
    ])
    expect(res.json.cart.lines).toHaveLength(1)
    expect(res.json.cart.lines[0]).toMatchObject({ sku: "PEN-1", quantity: 3, unitPrice: 1000 })
  })

  it("refuses a variant that requires personalization, like a bare add", async () => {
    const h = await commerceHarness(closers)
    h.run(
      "UPDATE products SET personalization = ?",
      JSON.stringify({
        enabled: true,
        fields: [{ key: "name", type: "text", label: "Name", required: true }],
      }),
    )
    const res = await h.client().call("shop/cart/addMany", { csv: "PEN-1,1" })
    expect(res.status).toBe(200)
    expect(res.json.results[0]).toMatchObject({ status: "rejected" })
    expect(res.json.cart.lines).toEqual([])
  })

  it("rejects an oversized body", async () => {
    const h = await commerceHarness(closers)
    const res = await h.client().call("shop/cart/addMany", { csv: "x".repeat(100_001) })
    expect(res.status).toBe(400)
  })

  it("limits quick orders per address even when every request starts a fresh cart", async () => {
    const h = await commerceHarness(closers)
    let blocked = 0
    for (let i = 0; i < 70; i++) {
      const res = await h.client().call("shop/cart/addMany", { csv: "PEN-1,1" })
      if (res.status === 429) blocked++
    }
    expect(blocked).toBeGreaterThan(0)
  })
})
