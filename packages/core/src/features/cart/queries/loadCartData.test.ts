import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { compilePromotions, type PromotionRow } from "../../promotions"
import { calculate } from "../calculate/calculate"
import type { CalcConfig } from "../calculate/types"
import { loadCartData } from "./loadCartData"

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
    "INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_1', ?, ?)",
    NOW,
    NOW,
  )
  run(
    `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
     VALUES (?, 'en', 'Pen', 'pen', ?, ?)`,
    product,
    NOW,
    NOW,
  )
  const variant = run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, fulfillment_type,
       created_at, updated_at) VALUES ('var_1', ?, 'PEN-1', ?, 'digital', ?, ?)`,
    product,
    tax,
    NOW,
    NOW,
  )
  const collection = run(
    "INSERT INTO collections (public_id, position, created_at, updated_at) VALUES ('col_1', 0, ?, ?)",
    NOW,
    NOW,
  )
  run(
    "INSERT INTO collection_variants (collection_id, variant_id, position) VALUES (?, ?, 0)",
    collection,
    variant,
  )
  const list = run(
    `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
       created_at, updated_at) VALUES ('pl_1', 'base', ?, 'USD', 'base', 0, 0, ?, ?)`,
    channel,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO prices (price_list_id, variant_id, amount, currency, created_at, updated_at)
     VALUES (?, ?, 5000, 'USD', ?, ?)`,
    list,
    variant,
    NOW,
    NOW,
  )
  const cart = run(
    `INSERT INTO carts (public_id, channel_id, currency, coupon_codes, expires_at, created_at,
       updated_at) VALUES ('cart_1', ?, 'USD', '[]', ?, ?, ?)`,
    channel,
    NOW + 1000,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO cart_lines (cart_id, variant_id, quantity, line_key, created_at, updated_at)
     VALUES (?, ?, 1, '', ?, ?)`,
    cart,
    variant,
    NOW,
    NOW,
  )
}

const promo = (collectionId: number): PromotionRow => ({
  id: 1,
  publicId: "prm_1",
  name: "collection discount",
  startsAt: null,
  endsAt: null,
  enabled: true,
  priority: 0,
  couponCode: null,
  usageLimit: null,
  perCustomerLimit: null,
  used: 0,
  conditions: [{ code: "containsProducts", args: { collectionIds: [collectionId] } }],
  actions: [{ code: "linePercent", args: { collectionIds: [collectionId], bp: 1000 } }],
  stackable: true,
  applyToContract: false,
  version: 0,
  createdAt: NOW,
  updatedAt: NOW,
})

it("loads variant collection memberships so collection-filtered promotions apply", async () => {
  const db = openTestDb()
  try {
    seed(db)
    const collectionId = Number(
      db.prepare("SELECT id FROM collections WHERE public_id = 'col_1'").pluck().get(),
    )
    const p = sqlitePlatform(db)
    const rows = [promo(collectionId)]
    const compiled = compilePromotions(rows, [{ promotionId: 1, channelId: 1 }])
    expect(compiled.invalid).toEqual([])
    const data = await loadCartData(p, {
      cartPublicId: "cart_1",
      lang: "en",
      promotions: compiled.byChannel.get(1) ?? [],
    })
    expect(data?.lines[0]?.collectionIds).toEqual([collectionId])
    const config: CalcConfig = {
      channel: { id: 1, defaultTaxZoneId: null, pricesIncludeTax: false },
      promotions: compiled.byChannel.get(1) ?? [],
      shippingMethods: [],
      tax: { zones: [], categories: [], rates: [] },
      now: NOW,
    }
    const totals = calculate(data!, config)
    expect(totals.lines[0]?.discount).toBe(500)
    expect(totals.promotions).toEqual([{ promotionId: 1, effective: true, discount: 500 }])
  } finally {
    db.close()
  }
})
