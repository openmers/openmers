import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { loadForWrite } from "../lines/shared"
import { loadCartData } from "./loadCartData"
import { resolveSkus } from "./resolveSkus"

const NOW = 1_700_000_000_000

function seed(db: Database.Database) {
  const run = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  const channel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
     VALUES ('chn_1', 'web', 'USD', '["USD"]', '["en"]', ?, ?)`,
    NOW,
    NOW,
  )
  const tax = run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('std', 'std', ?, ?)",
    NOW,
    NOW,
  )
  const product = run(
    "INSERT INTO products (public_id, personalization, created_at, updated_at) VALUES ('prod_1', '{bad', ?, ?)",
    NOW,
    NOW,
  )
  const variant = run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, personalization,
       created_at, updated_at) VALUES ('var_1', ?, 'A1', ?, '{bad', ?, ?)`,
    product,
    tax,
    NOW,
    NOW,
  )
  const cart = run(
    `INSERT INTO carts (public_id, channel_id, currency, shipping_address, coupon_codes,
       expires_at, created_at, updated_at) VALUES ('cart_1', ?, 'USD', '{bad', '{bad', ?, ?, ?)`,
    channel,
    NOW,
    NOW,
    NOW,
  )
  return { channel, product, variant, cart, run }
}

describe("cart JSON column parsing", () => {
  it("falls back to null/[] when DB JSON is malformed", async () => {
    const db = openTestDb()
    try {
      seed(db)
      const p = sqlitePlatform(db)
      const data = await loadCartData(p, { cartPublicId: "cart_1", lang: "en" })
      expect(data?.cart.shippingAddress).toBeNull()
      expect(data?.cart.couponCodes).toEqual([])
      expect(data?.cart.billingAddress).toBeNull()

      const skus = await resolveSkus(p, 1, ["A1"])
      expect(skus.get("A1")).toEqual([
        {
          variantId: expect.any(Number),
          publicId: "var_1",
          inChannel: false,
          product: null,
          variant: null,
        },
      ])

      const ctx = { platform: p, now: NOW }
      const loaded = await loadForWrite(ctx, { cartPublicId: "cart_1", variantPublicId: "var_1" })
      expect(loaded.variant.product).toBeNull()
      expect(loaded.variant.variant).toBeNull()
    } finally {
      db.close()
    }
  })

  it("keeps valid DB JSON values", async () => {
    const db = openTestDb()
    try {
      const { run } = seed(db)
      run(`UPDATE carts SET shipping_address = '{"city":"Berlin"}', coupon_codes = '["SAVE"]'`)
      run(`UPDATE products SET personalization = '{"enabled":true}'`)
      run(`UPDATE product_variants SET personalization = '{"fields":[]}'`)
      const p = sqlitePlatform(db)
      const data = await loadCartData(p, { cartPublicId: "cart_1", lang: "en" })
      expect(data?.cart.shippingAddress).toEqual({ city: "Berlin" })
      expect(data?.cart.couponCodes).toEqual(["SAVE"])
      expect((await resolveSkus(p, 1, ["A1"])).get("A1")?.[0]?.product).toEqual({
        enabled: true,
      })
      const loaded = await loadForWrite(
        { platform: p, now: NOW },
        { cartPublicId: "cart_1", variantPublicId: "var_1" },
      )
      expect(loaded.variant).toEqual({
        id: expect.any(Number),
        product: { enabled: true },
        variant: { fields: [] },
      })
    } finally {
      db.close()
    }
  })
})
