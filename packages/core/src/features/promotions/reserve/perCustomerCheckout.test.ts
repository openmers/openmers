import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { calculate } from "../../cart/calculate/calculate"
import type { CalcConfig } from "../../cart/calculate/types"
import { addLine } from "../../cart/lines/addLine"
import { loadCartData } from "../../cart/queries/loadCartData"
import { createReservation } from "../../checkout/reserve/createReservation"
import { loadPromotions } from "../queries/loadPromotions"
import { compilePromotions } from "../registry/compilePromotions"

const NOW = 1_700_000_000_000
let db: Database.Database
let carts = 0
const run = (sql: string, ...args: unknown[]) =>
  Number(db.prepare(sql).run(...args).lastInsertRowid)

/** One channel, one priced digital variant and an automatic 10% promotion, once per customer. */
function seed() {
  run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
     VALUES ('chn_web', 'web', 'USD', '["USD"]', '["en"]', ?, ?)`,
    NOW,
    NOW,
  )
  run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('std', 'std', ?, ?)",
    NOW,
    NOW,
  )
  run("INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_1', ?, ?)", NOW, NOW)
  run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, fulfillment_type, track_inventory,
       created_at, updated_at) VALUES ('var_1', 1, 'PEN-1', 1, 'digital', 0, ?, ?)`,
    NOW,
    NOW,
  )
  run("INSERT INTO product_channels (product_id, channel_id, created_at) VALUES (1, 1, ?)", NOW)
  run("INSERT INTO variant_channels (variant_id, channel_id, created_at) VALUES (1, 1, ?)", NOW)
  run(
    `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
       created_at, updated_at) VALUES ('pl_1', 'base', 1, 'USD', 'base', 0, 0, ?, ?)`,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO prices (price_list_id, variant_id, amount, currency, created_at, updated_at)
     VALUES (1, 1, 5000, 'USD', ?, ?)`,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
     VALUES ('pm', 'pm', 0, 'manual', ?, ?)`,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO promotions (public_id, name, enabled, priority, per_customer_limit, conditions,
       actions, stackable, created_at, updated_at)
     VALUES ('prm_1', 'Once', 1, 0, 1, '[]', '[{"code":"linePercent","args":{"bp":1000}}]', 1, ?, ?)`,
    NOW,
    NOW,
  )
  run("INSERT INTO promotion_channels (promotion_id, channel_id, created_at) VALUES (1, 1, ?)", NOW)
}

async function checkout(
  owner: { customerId: number | null; email: string | null },
  /** Promotions read earlier, as a running server keeps them. */
  kept?: Awaited<ReturnType<typeof loadPromotions>>,
) {
  const publicId = `cart_${++carts}`
  run(
    `INSERT INTO carts (public_id, channel_id, currency, coupon_codes, customer_id, email,
       expires_at, created_at, updated_at) VALUES (?, 1, 'USD', '[]', ?, ?, ?, ?, ?)`,
    publicId,
    owner.customerId,
    owner.email,
    NOW + 1000,
    NOW,
    NOW,
  )
  const ctx = { platform: sqlitePlatform(db), now: NOW }
  await addLine(ctx, { cartPublicId: publicId, variantPublicId: "var_1", quantity: 1 })
  const { rows, links } = kept ?? (await loadPromotions(ctx.platform))
  const promotions = compilePromotions(rows, links).byChannel.get(1) ?? []
  const config: CalcConfig = {
    channel: { id: 1, defaultTaxZoneId: null, pricesIncludeTax: false },
    promotions,
    shippingMethods: [],
    tax: { zones: [], categories: [], rates: [] },
    now: NOW,
  }
  const data = await loadCartData(ctx.platform, { cartPublicId: publicId, lang: "en", promotions })
  if (!data) throw new Error("cart not found")
  const totals = calculate(data, config)
  await createReservation(ctx, { data, totals, paymentMethodId: 1, expiresAt: NOW + 60_000 })
  return totals.discount
}

beforeEach(() => {
  db = openTestDb()
  seed()
})
afterEach(() => db.close())

describe("per-customer promotion limit at checkout", () => {
  it("a used-up automatic promotion drops from the next cart instead of blocking the checkout", async () => {
    const customerId = run(
      `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
       VALUES ('cus_1', 'A@example.com', 'a@example.com', 'checkout', ?, ?)`,
      NOW,
      NOW,
    )
    expect(await checkout({ customerId, email: null })).toBe(500)
    expect(await checkout({ customerId, email: null })).toBe(0)
    // Another buyer still gets it.
    expect(await checkout({ customerId: null, email: "b@example.com" })).toBe(500)
  })

  it("a promotion that ran out drops from the cart although the kept rows still count it as free", async () => {
    run("UPDATE promotions SET per_customer_limit = NULL, usage_limit = 1")
    const kept = await loadPromotions(sqlitePlatform(db))
    expect(await checkout({ customerId: null, email: "a@example.com" }, kept)).toBe(500)
    expect(await checkout({ customerId: null, email: "b@example.com" }, kept)).toBe(0)
  })

  it("a guest is counted by e-mail, normalized like the reserve guard", async () => {
    expect(await checkout({ customerId: null, email: "g@example.com" })).toBe(500)
    expect(await checkout({ customerId: null, email: " G@Example.com " })).toBe(0)
    expect(db.prepare("SELECT count(*) FROM checkout_reservations").pluck().get()).toBe(2)
  })
})
